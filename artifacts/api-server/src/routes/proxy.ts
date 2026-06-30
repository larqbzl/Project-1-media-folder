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

type KeyStore = {
  pexelsKey?: string;
  pixabayKey?: string;
  googleApiKey?: string;
  googleCx?: string;
};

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
    googleApiKey: process.env["GOOGLE_API_KEY"] ?? "",
    googleCx: process.env["GOOGLE_CX"] ?? "",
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

/**
 * Safe fetch wrapper — reads the response as text first, then tries JSON.
 * Pixabay and Google may return plain-text errors that crash .json().
 */
async function safeFetch(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, options);
  const text = await res.text();
  logger.debug({ status: res.status, url, body: text.slice(0, 200) }, "upstream response");

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error: text.trim() };
  }

  return { ok: res.ok, status: res.status, data };
}

// ── GET /keys ──────────────────────────────────────────────────────────────
router.get("/keys", async (_req, res): Promise<void> => {
  const store = loadKeys();
  res.json({
    pexelsSet: Boolean(store.pexelsKey),
    pixabaySet: Boolean(store.pixabayKey),
    googleSet: Boolean(store.googleApiKey) && Boolean(store.googleCx),
  });
});

// ── POST /keys ─────────────────────────────────────────────────────────────
router.post("/keys", async (req, res): Promise<void> => {
  const { pexelsKey, pixabayKey, googleApiKey, googleCx } = req.body as {
    pexelsKey?: string;
    pixabayKey?: string;
    googleApiKey?: string;
    googleCx?: string;
  };

  const current = loadKeys();

  if (typeof pexelsKey === "string" && pexelsKey.trim()) current.pexelsKey = pexelsKey.trim();
  if (typeof pixabayKey === "string" && pixabayKey.trim()) current.pixabayKey = pixabayKey.trim();
  if (typeof googleApiKey === "string" && googleApiKey.trim()) current.googleApiKey = googleApiKey.trim();
  if (typeof googleCx === "string" && googleCx.trim()) current.googleCx = googleCx.trim();

  saveKeys(current);
  req.log.info("API keys updated");

  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
    googleSet: Boolean(current.googleApiKey) && Boolean(current.googleCx),
  });
});

// ── DELETE /keys ───────────────────────────────────────────────────────────
router.delete("/keys", async (req, res): Promise<void> => {
  const { which } = req.query as { which?: string };
  const current = loadKeys();

  if (which === "pexels") current.pexelsKey = "";
  if (which === "pixabay") current.pixabayKey = "";
  if (which === "google") {
    current.googleApiKey = "";
    current.googleCx = "";
  }

  saveKeys(current);
  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
    googleSet: Boolean(current.googleApiKey) && Boolean(current.googleCx),
  });
});

// ── GET /proxy/pexels ──────────────────────────────────────────────────────
router.get("/proxy/pexels", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pexelsKey;

  if (!apiKey) {
    res.status(400).json({ error: "Pexels API key not configured. Add it in Settings." });
    return;
  }

  const { q = "", type = "videos", per_page = "15", min_width, min_height } =
    req.query as Record<string, string>;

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

  const { ok, status, data } = await safeFetch(upstream, { headers: { Authorization: apiKey } });

  if (!ok) {
    req.log.warn({ status }, "Pexels upstream error");
    res.status(status).json(data);
    return;
  }

  res.json(data);
});

// ── GET /proxy/pixabay ─────────────────────────────────────────────────────
router.get("/proxy/pixabay", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pixabayKey;

  if (!apiKey) {
    res.status(400).json({ error: "Pixabay API key not configured. Add it in Settings." });
    return;
  }

  const { q = "", type = "videos", per_page = "15", min_width } =
    req.query as Record<string, string>;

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

  const { ok, status, data } = await safeFetch(upstream, {
    headers: {
      Referer: "https://pixabay.com/",
      "User-Agent": "Mozilla/5.0 (compatible; MediaFinderProxy/1.0)",
    },
  });

  if (!ok || data?.error) {
    req.log.warn({ status, error: data?.error }, "Pixabay upstream error");
    res.status(ok ? 200 : status).json({ error: data?.error || "Pixabay request failed", hits: [] });
    return;
  }

  res.json(data);
});

// ── GET /proxy/google-images ───────────────────────────────────────────────
router.get("/proxy/google-images", async (req, res): Promise<void> => {
  const store = loadKeys();

  if (!store.googleApiKey || !store.googleCx) {
    res.status(400).json({ error: "Google API key and Search Engine ID not configured. Add them in Settings." });
    return;
  }

  const { q = "", count = "10" } = req.query as Record<string, string>;

  const params = new URLSearchParams({
    key: store.googleApiKey,
    cx: store.googleCx,
    searchType: "image",
    q,
    num: String(Math.min(10, Math.max(1, parseInt(count) || 10))),
  });

  req.log.info({ q, count }, "Proxying Google Images request");

  const { ok, status, data } = await safeFetch(
    `https://www.googleapis.com/customsearch/v1?${params}`
  );

  if (!ok || data?.error) {
    const msg = data?.error?.message || data?.error || "Google request failed";
    req.log.warn({ status, error: msg }, "Google upstream error");
    res.status(ok ? 200 : status).json({ error: msg, items: [] });
    return;
  }

  res.json(data);
});

// ── GET /proxy/pexels/test ─────────────────────────────────────────────────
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

// ── GET /proxy/pixabay/test ────────────────────────────────────────────────
router.get("/proxy/pixabay/test", async (req, res): Promise<void> => {
  const store = loadKeys();
  const apiKey = store.pixabayKey;

  if (!apiKey) {
    res.json({ valid: false, reason: "No key configured" });
    return;
  }

  req.log.info("Testing Pixabay key");

  const { ok, status, data } = await safeFetch(
    `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=car&per_page=3`,
    {
      headers: {
        Referer: "https://pixabay.com/",
        "User-Agent": "Mozilla/5.0 (compatible; MediaFinderProxy/1.0)",
      },
    }
  );

  req.log.info({ ok, status, hasHits: Array.isArray(data?.hits), error: data?.error }, "Pixabay test result");

  if (!ok || data?.error) {
    res.json({ valid: false, status, reason: data?.error || `HTTP ${status}` });
    return;
  }

  res.json({ valid: true, status, hits: data?.totalHits });
});

// ── GET /proxy/google-images/test ─────────────────────────────────────────
router.get("/proxy/google-images/test", async (req, res): Promise<void> => {
  const store = loadKeys();

  if (!store.googleApiKey || !store.googleCx) {
    res.json({ valid: false, reason: "Google API key or Search Engine ID not configured" });
    return;
  }

  req.log.info("Testing Google Custom Search key");

  const params = new URLSearchParams({
    key: store.googleApiKey,
    cx: store.googleCx,
    searchType: "image",
    q: "car",
    num: "1",
  });

  const { ok, status, data } = await safeFetch(
    `https://www.googleapis.com/customsearch/v1?${params}`
  );

  req.log.info({ ok, status, error: data?.error }, "Google test result");

  if (!ok || data?.error) {
    const msg = data?.error?.message || data?.error || `HTTP ${status}`;
    res.json({ valid: false, status, reason: msg });
    return;
  }

  res.json({
    valid: true,
    status,
    totalResults: data?.searchInformation?.totalResults,
    items: data?.items?.length ?? 0,
  });
});

export default router;
