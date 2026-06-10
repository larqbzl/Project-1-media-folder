import { Router, type IRouter } from "express";
import path from "path";
import fs from "fs";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ── Key storage ────────────────────────────────────────────────────────────
const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const dataDir = path.resolve(workspaceRoot, "artifacts/api-server/data");
const keysFile = path.resolve(dataDir, "api-keys.json");

type KeyStore = { pexelsKey?: string; pixabayKey?: string };

function loadKeys(): KeyStore {
  try {
    if (fs.existsSync(keysFile)) {
      return JSON.parse(fs.readFileSync(keysFile, "utf8"));
    }
  } catch (err) {
    logger.warn({ err }, "Failed to read api-keys.json, using env fallback");
  }
  return {
    pexelsKey: process.env["PEXELS_KEY"] ?? "",
    pixabayKey: process.env["PIXABAY_KEY"] ?? "",
  };
}

function saveKeys(store: KeyStore): void {
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(keysFile, JSON.stringify(store, null, 2));
  } catch (err) {
    logger.error({ err }, "Failed to write api-keys.json");
  }
}

// ── GET /keys — return whether keys are set (never return actual values) ──
router.get("/keys", async (req, res): Promise<void> => {
  const store = loadKeys();
  res.json({
    pexelsSet: Boolean(store.pexelsKey),
    pixabaySet: Boolean(store.pixabayKey),
  });
});

// ── POST /keys — save keys ─────────────────────────────────────────────────
router.post("/keys", async (req, res): Promise<void> => {
  const { pexelsKey, pixabayKey } = req.body as {
    pexelsKey?: string;
    pixabayKey?: string;
  };

  const current = loadKeys();

  if (typeof pexelsKey === "string" && pexelsKey.trim()) {
    current.pexelsKey = pexelsKey.trim();
  }
  if (typeof pixabayKey === "string" && pixabayKey.trim()) {
    current.pixabayKey = pixabayKey.trim();
  }

  saveKeys(current);
  req.log.info("API keys updated");

  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
  });
});

// ── DELETE /keys — clear a specific key ───────────────────────────────────
router.delete("/keys", async (req, res): Promise<void> => {
  const { which } = req.query as { which?: string };
  const current = loadKeys();

  if (which === "pexels") current.pexelsKey = "";
  if (which === "pixabay") current.pixabayKey = "";

  saveKeys(current);
  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
  });
});

// ── GET /proxy/pexels — proxy Pexels API calls ────────────────────────────
router.get("/proxy/pexels", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pexelsKey;

  if (!apiKey) {
    res.status(400).json({ error: "Pexels API key not configured. Add it in Settings." });
    return;
  }

  const { q = "", type = "videos", per_page = "15", min_width, min_height } = req.query as Record<
    string,
    string
  >;

  let upstream: string;
  if (type === "photos") {
    const params = new URLSearchParams({ query: q, per_page });
    upstream = `https://api.pexels.com/v1/search?${params}`;
  } else {
    const params = new URLSearchParams({ query: q, per_page });
    if (min_width) params.set("min_width", min_width);
    if (min_height) params.set("min_height", min_height);
    upstream = `https://api.pexels.com/videos/search?${params}`;
  }

  req.log.info({ type, q }, "Proxying Pexels request");

  const upstreamRes = await fetch(upstream, {
    headers: { Authorization: apiKey },
  });

  const data = await upstreamRes.json();

  if (!upstreamRes.ok) {
    req.log.warn({ status: upstreamRes.status }, "Pexels upstream error");
    res.status(upstreamRes.status).json(data);
    return;
  }

  res.json(data);
});

// ── GET /proxy/pixabay — proxy Pixabay API calls ──────────────────────────
router.get("/proxy/pixabay", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pixabayKey;

  if (!apiKey) {
    res.status(400).json({ error: "Pixabay API key not configured. Add it in Settings." });
    return;
  }

  const { q = "", type = "videos", per_page = "15", min_width } = req.query as Record<
    string,
    string
  >;

  let upstream: string;
  if (type === "photos") {
    const params = new URLSearchParams({ key: apiKey, q, per_page });
    if (min_width) params.set("min_width", min_width);
    upstream = `https://pixabay.com/api/?${params}`;
  } else {
    const params = new URLSearchParams({ key: apiKey, q, per_page });
    if (min_width) params.set("min_width", min_width);
    upstream = `https://pixabay.com/api/videos/?${params}`;
  }

  req.log.info({ type, q }, "Proxying Pixabay request");

  const upstreamRes = await fetch(upstream);
  const data = await upstreamRes.json();

  if (!upstreamRes.ok) {
    req.log.warn({ status: upstreamRes.status }, "Pixabay upstream error");
    res.status(upstreamRes.status).json(data);
    return;
  }

  res.json(data);
});

// ── GET /proxy/pexels/test — validate Pexels key ─────────────────────────
router.get("/proxy/pexels/test", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pexelsKey;

  if (!apiKey) {
    res.json({ valid: false, reason: "No key configured" });
    return;
  }

  const upstreamRes = await fetch(
    "https://api.pexels.com/v1/search?query=car&per_page=1",
    { headers: { Authorization: apiKey } }
  );

  res.json({ valid: upstreamRes.ok, status: upstreamRes.status });
});

// ── GET /proxy/pixabay/test — validate Pixabay key ───────────────────────
router.get("/proxy/pixabay/test", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pixabayKey;

  if (!apiKey) {
    res.json({ valid: false, reason: "No key configured" });
    return;
  }

  const upstreamRes = await fetch(
    `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=car&per_page=1`
  );
  const data = await upstreamRes.json();

  res.json({ valid: upstreamRes.ok && !data.error, status: upstreamRes.status });
});

export default router;
