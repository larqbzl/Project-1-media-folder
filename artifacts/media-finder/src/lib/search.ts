export type SearchResult = {
  id: string;
  source: "Archive.org" | "Pexels" | "Pixabay" | "Wikimedia" | "Google";
  type: "video" | "photo";
  title: string;
  thumbnailUrl: string;
  url: string;
  downloadUrl: string;
  qualityBadge: string;
  metadata?: {
    year?: string | number;
    downloads?: number;
    size?: number;
    format?: string;
    duration?: number;
    author?: string;
    license?: string;
    largeFile?: boolean;
    displayUrl?: string;
  };
};

const MAX_FILE_SIZE = 800 * 1024 * 1024; // 800MB
const LARGE_FILE_THRESHOLD = 200 * 1024 * 1024; // 200MB

/** Remove noisy words before sending to stock sites */
export function cleanQueryForStockSites(query: string): string {
  const stopWords = /\b(photo|video|footage|real|original|USA|TV|commercial|advertisement|ad)\b/gi;
  return query.replace(stopWords, "").replace(/\s{2,}/g, " ").trim();
}

/** Strip trailing "video" or "photo" keyword from a query */
export function stripMediaTypeWord(query: string): string {
  return query.replace(/\s+(video|photo)\s*$/i, "").trim();
}

// ─── Archive.org ───────────────────────────────────────────────────────────

async function fetchArchiveSearch(url: string): Promise<any[]> {
  console.log("[Archive.org] Fetching:", url);
  const res = await fetch(url);
  console.log("[Archive.org] Status:", res.status, url);
  const data = await res.json();
  console.log("[Archive.org] Response docs:", data?.response?.docs?.length ?? 0, url);
  return data?.response?.docs ?? [];
}

async function fetchArchiveMetadata(identifier: string): Promise<any> {
  const url = `https://archive.org/metadata/${identifier}`;
  console.log("[Archive.org] Metadata fetch:", url);
  const res = await fetch(url);
  const data = await res.json();
  console.log("[Archive.org] Metadata for", identifier, "— files:", data?.files?.length ?? 0);
  return data;
}

export async function searchArchive(query: string, limit: number = 3): Promise<SearchResult[]> {
  const commercialQ = encodeURIComponent(
    query + " AND mediatype:movies AND subject:(commercial OR advertisement OR ad)"
  );
  const reviewQ = encodeURIComponent(
    query + " AND mediatype:movies AND subject:(review OR test+drive OR automotive)"
  );
  const baseQ = encodeURIComponent(query + " AND mediatype:movies");

  const urlA = `https://archive.org/advancedsearch.php?q=${commercialQ}&fl[]=identifier,title,description,year,subject,downloads,avg_rating&sort[]=downloads+desc&rows=10&output=json`;
  const urlB = `https://archive.org/advancedsearch.php?q=${reviewQ}&fl[]=identifier,title,description,year,subject,downloads&sort[]=downloads+desc&rows=10&output=json`;
  const urlBase = `https://archive.org/advancedsearch.php?q=${baseQ}&fl[]=identifier,title,description,year,subject,downloads&sort[]=downloads+desc&rows=10&output=json`;

  let allDocs: any[] = [];
  try {
    const [docsA, docsB, docsBase] = await Promise.all([
      fetchArchiveSearch(urlA).catch(() => []),
      fetchArchiveSearch(urlB).catch(() => []),
      fetchArchiveSearch(urlBase).catch(() => []),
    ]);

    const seen = new Set<string>();
    for (const doc of [...docsA, ...docsB, ...docsBase]) {
      if (!seen.has(doc.identifier)) {
        seen.add(doc.identifier);
        allDocs.push(doc);
      }
    }
  } catch (err) {
    console.error("[Archive.org] Search error:", err);
    return [];
  }

  if (allDocs.length === 0) return [];

  allDocs.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  const candidates = allDocs.slice(0, 8);

  const results: SearchResult[] = [];

  for (const doc of candidates) {
    if (results.length >= limit) break;
    try {
      const meta = await fetchArchiveMetadata(doc.identifier);
      if (!meta?.files) continue;

      const videoFiles = meta.files.filter((f: any) => {
        const name: string = f.name || "";
        return (
          name.endsWith(".mp4") ||
          name.endsWith(".avi") ||
          name.endsWith(".mov") ||
          name.endsWith(".mpg") ||
          name.endsWith(".mpeg")
        );
      });

      const underLimit = videoFiles.filter((f: any) => parseInt(f.size || "0") < MAX_FILE_SIZE);
      if (underLimit.length === 0 && videoFiles.length === 0) continue;

      const pool = underLimit.length > 0 ? underLimit : videoFiles;
      pool.sort((a: any, b: any) => {
        const aIsMp4 = a.name?.endsWith(".mp4") ? 1 : 0;
        const bIsMp4 = b.name?.endsWith(".mp4") ? 1 : 0;
        if (aIsMp4 !== bIsMp4) return bIsMp4 - aIsMp4;
        return parseInt(b.size || "0") - parseInt(a.size || "0");
      });

      const bestFile = pool[0];
      const fileSize = parseInt(bestFile.size || "0");
      const ext = bestFile.name.split(".").pop()?.toUpperCase() || "MP4";

      let duration: number | undefined;
      const lenStr = meta.metadata?.length || meta.metadata?.runtime;
      if (lenStr) {
        const parsed = parseFloat(lenStr);
        if (!isNaN(parsed)) duration = Math.round(parsed);
      }

      results.push({
        id: doc.identifier,
        source: "Archive.org",
        type: "video",
        title: doc.title || doc.identifier,
        thumbnailUrl: `https://archive.org/services/img/${doc.identifier}`,
        url: `https://archive.org/details/${doc.identifier}`,
        downloadUrl: `https://archive.org/download/${doc.identifier}/${bestFile.name}`,
        qualityBadge: ext,
        metadata: {
          year: doc.year,
          downloads: doc.downloads,
          size: fileSize,
          format: ext,
          duration,
          largeFile: fileSize > LARGE_FILE_THRESHOLD,
        },
      });
    } catch (err) {
      console.error("[Archive.org] Metadata error for", doc.identifier, err);
    }
  }

  return results;
}

// ─── Pexels (via server proxy) ─────────────────────────────────────────────

export async function searchPexels(
  query: string,
  limit: number = 3,
  type: "all" | "video" | "photo" = "all"
): Promise<SearchResult[]> {
  const cleaned = stripMediaTypeWord(cleanQueryForStockSites(query));
  const results: SearchResult[] = [];

  if (type === "all" || type === "video") {
    const urlWith = `/api/proxy/pexels?q=${encodeURIComponent(cleaned)}&type=videos&per_page=15&min_width=1920&min_height=1080`;
    const urlWithout = `/api/proxy/pexels?q=${encodeURIComponent(cleaned)}&type=videos&per_page=15`;
    console.log("[Pexels Video] Requesting:", urlWith);

    try {
      let vData: any = null;
      const r1 = await fetch(urlWith);
      console.log("[Pexels Video] Status (with filter):", r1.status);

      if (r1.status === 400) {
        const err = await r1.json();
        console.warn("[Pexels Video] Key error:", err);
        throw new Error(err.error || "Pexels key not configured");
      }

      vData = await r1.json();
      console.log("[Pexels Video] Response:", vData);

      if (!vData?.videos?.length) {
        console.log("[Pexels Video] No results with filter, retrying without:", urlWithout);
        const r2 = await fetch(urlWithout);
        console.log("[Pexels Video] Status (no filter):", r2.status);
        vData = await r2.json();
        console.log("[Pexels Video] Fallback response:", vData);
      }

      if (vData?.videos) {
        for (const v of vData.videos) {
          if (results.filter((r) => r.type === "video").length >= limit) break;
          const files1080 = v.video_files.filter((f: any) => f.width >= 1920);
          if (files1080.length === 0) continue;
          files1080.sort((a: any, b: any) => b.width - a.width);
          const best = files1080[0];
          results.push({
            id: `pex_v_${v.id}`,
            source: "Pexels",
            type: "video",
            title: `Video by ${v.user.name}`,
            thumbnailUrl: v.image,
            url: v.url,
            downloadUrl: best.link,
            qualityBadge: best.width >= 3840 ? "4K" : "1080p",
            metadata: { duration: v.duration, author: v.user.name },
          });
        }
      }
    } catch (err) {
      console.error("[Pexels Video] Error:", err);
      throw err;
    }
  }

  if (type === "all" || type === "photo") {
    const urlP = `/api/proxy/pexels?q=${encodeURIComponent(cleaned)}&type=photos&per_page=15`;
    console.log("[Pexels Photo] Requesting:", urlP);
    try {
      const pRes = await fetch(urlP);
      console.log("[Pexels Photo] Status:", pRes.status);

      if (pRes.status === 400) {
        const err = await pRes.json();
        console.warn("[Pexels Photo] Key error:", err);
        throw new Error(err.error || "Pexels key not configured");
      }

      const pData = await pRes.json();
      console.log("[Pexels Photo] Response:", pData);

      if (pData?.photos) {
        for (const p of pData.photos) {
          if (results.filter((r) => r.type === "photo").length >= limit) break;
          if (Math.max(p.width, p.height) < 2000) continue;
          results.push({
            id: `pex_p_${p.id}`,
            source: "Pexels",
            type: "photo",
            title: `Photo by ${p.photographer}`,
            thumbnailUrl: p.src.medium,
            url: p.url,
            downloadUrl: p.src.original,
            qualityBadge: `${p.width}×${p.height}`,
            metadata: { author: p.photographer },
          });
        }
      }
    } catch (err) {
      console.error("[Pexels Photo] Error:", err);
      if (type === "photo") throw err;
    }
  }

  return results.slice(0, limit * 2);
}

// ─── Pixabay (via server proxy) ────────────────────────────────────────────

export async function searchPixabay(
  query: string,
  limit: number = 3,
  type: "all" | "video" | "photo" = "all"
): Promise<SearchResult[]> {
  const cleaned = stripMediaTypeWord(cleanQueryForStockSites(query));
  const results: SearchResult[] = [];

  if (type === "all" || type === "video") {
    const urlWith = `/api/proxy/pixabay?q=${encodeURIComponent(cleaned)}&type=videos&per_page=15&min_width=1920`;
    const urlWithout = `/api/proxy/pixabay?q=${encodeURIComponent(cleaned)}&type=videos&per_page=15`;
    console.log("[Pixabay Video] Requesting:", urlWith);

    try {
      let vData: any = null;
      const r1 = await fetch(urlWith);
      console.log("[Pixabay Video] Status (with filter):", r1.status);

      if (r1.status === 400) {
        const err = await r1.json();
        console.warn("[Pixabay Video] Key error:", err);
        throw new Error(err.error || "Pixabay key not configured");
      }

      vData = await r1.json();
      console.log("[Pixabay Video] Response:", vData);

      if (!vData?.hits?.length) {
        console.log("[Pixabay Video] No results with filter, retrying without:", urlWithout);
        const r2 = await fetch(urlWithout);
        console.log("[Pixabay Video] Status (no filter):", r2.status);
        vData = await r2.json();
        console.log("[Pixabay Video] Fallback response:", vData);
      }

      if (vData?.hits) {
        for (const v of vData.hits) {
          if (results.filter((r) => r.type === "video").length >= limit) break;
          const vids = v.videos;
          const best = vids.large || vids.medium || vids.small;
          if (!best || best.width < 1920) continue;
          results.push({
            id: `pix_v_${v.id}`,
            source: "Pixabay",
            type: "video",
            title: `Video by ${v.user}`,
            thumbnailUrl: `https://i.vimeocdn.com/video/${v.picture_id}_640x360.jpg`,
            url: v.pageURL,
            downloadUrl: best.url,
            qualityBadge: best.width >= 3840 ? "4K" : "1080p",
            metadata: { duration: v.duration, author: v.user },
          });
        }
      }
    } catch (err) {
      console.error("[Pixabay Video] Error:", err);
      throw err;
    }
  }

  if (type === "all" || type === "photo") {
    const urlWith = `/api/proxy/pixabay?q=${encodeURIComponent(cleaned)}&type=photos&per_page=15&min_width=2000`;
    const urlWithout = `/api/proxy/pixabay?q=${encodeURIComponent(cleaned)}&type=photos&per_page=15`;
    console.log("[Pixabay Photo] Requesting:", urlWith);

    try {
      let pData: any = null;
      const r1 = await fetch(urlWith);
      console.log("[Pixabay Photo] Status (with filter):", r1.status);

      if (r1.status === 400) {
        const err = await r1.json();
        console.warn("[Pixabay Photo] Key error:", err);
        if (type === "photo") throw new Error(err.error || "Pixabay key not configured");
      } else {
        pData = await r1.json();
        console.log("[Pixabay Photo] Response:", pData);

        if (!pData?.hits?.length) {
          console.log("[Pixabay Photo] No results with filter, retrying without:", urlWithout);
          const r2 = await fetch(urlWithout);
          console.log("[Pixabay Photo] Status (no filter):", r2.status);
          pData = await r2.json();
          console.log("[Pixabay Photo] Fallback response:", pData);
        }

        if (pData?.hits) {
          for (const p of pData.hits) {
            if (results.filter((r) => r.type === "photo").length >= limit) break;
            if (Math.max(p.imageWidth, p.imageHeight) < 2000) continue;
            results.push({
              id: `pix_p_${p.id}`,
              source: "Pixabay",
              type: "photo",
              title: `Photo by ${p.user}`,
              thumbnailUrl: p.webformatURL,
              url: p.pageURL,
              downloadUrl: p.largeImageURL,
              qualityBadge: `${p.imageWidth}×${p.imageHeight}`,
              metadata: { author: p.user },
            });
          }
        }
      }
    } catch (err) {
      console.error("[Pixabay Photo] Error:", err);
      if (type === "photo") throw err;
    }
  }

  return results.slice(0, limit * 2);
}

// ─── Wikimedia ─────────────────────────────────────────────────────────────

export async function searchWikimedia(query: string, limit: number = 3): Promise<SearchResult[]> {
  const cleaned = stripMediaTypeWord(cleanQueryForStockSites(query));
  const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&srnamespace=6&srlimit=15&format=json&origin=*`;
  console.log("[Wikimedia] Search URL:", searchUrl);

  try {
    const res = await fetch(searchUrl);
    console.log("[Wikimedia] Status:", res.status);
    const data = await res.json();
    console.log("[Wikimedia] Search response:", data);

    if (!data?.query?.search?.length) return [];

    const results: SearchResult[] = [];

    for (const item of data.query.search) {
      if (results.length >= limit) break;

      const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(item.title)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json&origin=*`;
      console.log("[Wikimedia] Info URL:", infoUrl);

      try {
        const infoRes = await fetch(infoUrl);
        console.log("[Wikimedia] Info status:", infoRes.status, item.title);
        const infoData = await infoRes.json();
        console.log("[Wikimedia] Info data for", item.title, ":", infoData);

        const pages = infoData?.query?.pages;
        if (!pages) continue;

        const pageId = Object.keys(pages)[0];
        const info = pages[pageId]?.imageinfo?.[0];
        if (!info) continue;

        const passesSize = info.width >= 1920 || info.size >= 1_500_000;
        if (!passesSize) {
          console.log("[Wikimedia] Skipping (too small):", item.title, info.width, info.size);
          continue;
        }

        const license =
          info.extmetadata?.LicenseShortName?.value ||
          info.extmetadata?.License?.value ||
          "Unknown license";
        const authorRaw =
          info.extmetadata?.Artist?.value ||
          info.extmetadata?.Credit?.value ||
          "Unknown";
        const author = authorRaw.replace(/<[^>]*>?/gm, "").trim();

        results.push({
          id: `wiki_${pageId}`,
          source: "Wikimedia",
          type: info.mime?.startsWith("video") ? "video" : "photo",
          title: item.title.replace("File:", ""),
          thumbnailUrl: info.url + "?width=400",
          url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(item.title)}`,
          downloadUrl: info.url,
          qualityBadge: info.width && info.height ? `${info.width}×${info.height}` : "HiRes",
          metadata: { license, author },
        });
      } catch (err) {
        console.error("[Wikimedia] Info error for", item.title, err);
      }
    }

    return results;
  } catch (err) {
    console.error("[Wikimedia] Search failed:", err);
    return [];
  }
}

// ─── Google Custom Search (via server proxy) ────────────────────────────────

export async function searchGoogleImages(
  query: string,
  limit: number = 10
): Promise<SearchResult[]> {
  const count = Math.min(10, Math.max(1, limit));
  const url = `/api/proxy/google-images?q=${encodeURIComponent(query)}&count=${count}`;
  console.log("[Google] Requesting:", url);

  const res = await fetch(url);
  console.log("[Google] Status:", res.status);

  if (res.status === 400) {
    const err = await res.json();
    console.warn("[Google] Key error:", err);
    throw new Error(err.error || "Google keys not configured");
  }

  const data = await res.json();
  console.log("[Google] Response items:", data?.items?.length ?? 0);

  if (data?.error) {
    throw new Error(data.error);
  }

  if (!data?.items?.length) return [];

  const results: SearchResult[] = [];

  for (const item of data.items) {
    const imageData = item.image || {};
    const width: number = imageData.width || 0;
    const height: number = imageData.height || 0;

    // Use the best available thumbnail — pagemap cse_thumbnail or Google's own
    const thumb =
      item.pagemap?.cse_thumbnail?.[0]?.src ||
      item.pagemap?.cse_image?.[0]?.src ||
      item.link;

    results.push({
      id: `goog_${encodeURIComponent(item.link).slice(0, 40)}_${results.length}`,
      source: "Google",
      type: "photo",
      title: item.title || "Google Image",
      thumbnailUrl: thumb,
      url: item.image?.contextLink || item.link,
      downloadUrl: item.link,
      qualityBadge: width && height ? `${width}×${height}` : "Web",
      metadata: {
        displayUrl: item.displayLink,
        author: item.displayLink,
      },
    });
  }

  return results;
}
