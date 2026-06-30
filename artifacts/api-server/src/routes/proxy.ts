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
  // Google Custom Search — kept inactive as reserve
  googleApiKey?: string;
  googleCx?: string;
  // DataForSEO Basic Auth
  dataForSeoLogin?: string;
  dataForSeoPassword?: string;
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
    dataForSeoLogin: process.env["DATAFORSEO_LOGIN"] ?? "",
    dataForSeoPassword: process.env["DATAFORSEO_PASSWORD"] ?? "",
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
 * Prevents crashes when upstream returns plain-text errors.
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
    dataForSeoSet: Boolean(store.dataForSeoLogin) && Boolean(store.dataForSeoPassword),
  });
});

// ── POST /keys ─────────────────────────────────────────────────────────────
router.post("/keys", async (req, res): Promise<void> => {
  const { pexelsKey, pixabayKey, dataForSeoLogin, dataForSeoPassword } = req.body as {
    pexelsKey?: string;
    pixabayKey?: string;
    dataForSeoLogin?: string;
    dataForSeoPassword?: string;
  };

  const current = loadKeys();

  if (typeof pexelsKey === "string" && pexelsKey.trim()) current.pexelsKey = pexelsKey.trim();
  if (typeof pixabayKey === "string" && pixabayKey.trim()) current.pixabayKey = pixabayKey.trim();
  if (typeof dataForSeoLogin === "string" && dataForSeoLogin.trim()) current.dataForSeoLogin = dataForSeoLogin.trim();
  if (typeof dataForSeoPassword === "string" && dataForSeoPassword.trim()) current.dataForSeoPassword = dataForSeoPassword.trim();

  saveKeys(current);
  req.log.info("API keys updated");

  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
    dataForSeoSet: Boolean(current.dataForSeoLogin) && Boolean(current.dataForSeoPassword),
  });
});

// ── DELETE /keys ───────────────────────────────────────────────────────────
router.delete("/keys", async (req, res): Promise<void> => {
  const { which } = req.query as { which?: string };
  const current = loadKeys();

  if (which === "pexels") current.pexelsKey = "";
  if (which === "pixabay") current.pixabayKey = "";
  if (which === "dataforseo") {
    current.dataForSeoLogin = "";
    current.dataForSeoPassword = "";
  }

  saveKeys(current);
  res.json({
    pexelsSet: Boolean(current.pexelsKey),
    pixabaySet: Boolean(current.pixabayKey),
    dataForSeoSet: Boolean(current.dataForSeoLogin) && Boolean(current.dataForSeoPassword),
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

// ── POST /proxy/dataforseo-images ──────────────────────────────────────────
router.post("/proxy/dataforseo-images", async (req, res): Promise<void> => {
  const store = loadKeys();

  if (!store.dataForSeoLogin || !store.dataForSeoPassword) {
    res.status(400).json({ error: "DataForSEO credentials not configured. Add them in Settings." });
    return;
  }

  const { query = "", count = 20 } = req.body as { query?: string; count?: number };

  const depth = Math.min(700, Math.max(10, Number(count) || 20));

  req.log.info({ query, depth }, "Proxying DataForSEO images request");

  const token = Buffer.from(`${store.dataForSeoLogin}:${store.dataForSeoPassword}`).toString("base64");

  const { ok, status, data } = await safeFetch(
    "https://api.dataforseo.com/v3/serp/google/images/live/advanced",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        {
          keyword: query,
          location_code: 2840,
          language_code: "en",
          depth,
        },
      ]),
    }
  );

  if (!ok) {
    req.log.warn({ status, error: data?.status_message }, "DataForSEO upstream error");
    res.status(status).json({ error: data?.status_message || "DataForSEO request failed", items: [] });
    return;
  }

  // Check DataForSEO-level status codes
  const taskStatusCode = data?.tasks?.[0]?.status_code;
  if (taskStatusCode && taskStatusCode !== 20000) {
    const msg = data?.tasks?.[0]?.status_message || `Task error ${taskStatusCode}`;
    req.log.warn({ taskStatusCode, msg }, "DataForSEO task error");
    res.status(200).json({ error: msg, items: [] });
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

  if (!ok || data?.error) {
    res.json({ valid: false, status, reason: data?.error || `HTTP ${status}` });
    return;
  }

  res.json({ valid: true, status, hits: data?.totalHits });
});

// ── GET /proxy/dataforseo-images/test ─────────────────────────────────────
router.get("/proxy/dataforseo-images/test", async (req, res): Promise<void> => {
  const store = loadKeys();

  if (!store.dataForSeoLogin || !store.dataForSeoPassword) {
    res.json({ valid: false, reason: "DataForSEO credentials not configured" });
    return;
  }

  req.log.info("Testing DataForSEO credentials");

  const token = Buffer.from(`${store.dataForSeoLogin}:${store.dataForSeoPassword}`).toString("base64");

  const { ok, status, data } = await safeFetch(
    "https://api.dataforseo.com/v3/serp/google/images/live/advanced",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        {
          keyword: "car",
          location_code: 2840,
          language_code: "en",
          depth: 10,
        },
      ]),
    }
  );

  req.log.info({ ok, status, statusCode: data?.status_code }, "DataForSEO test result");

  if (!ok) {
    res.json({ valid: false, status, reason: data?.status_message || `HTTP ${status}` });
    return;
  }

  const apiStatus = data?.status_code;
  if (apiStatus && apiStatus !== 20000) {
    res.json({ valid: false, status: apiStatus, reason: data?.status_message || `API error ${apiStatus}` });
    return;
  }

  const taskStatus = data?.tasks?.[0]?.status_code;
  if (taskStatus && taskStatus !== 20000) {
    res.json({ valid: false, reason: data?.tasks?.[0]?.status_message || `Task error ${taskStatus}` });
    return;
  }

  const itemCount = data?.tasks?.[0]?.result?.[0]?.items_count ?? 0;
  res.json({ valid: true, status: 200, items: itemCount });
});

export default router;
