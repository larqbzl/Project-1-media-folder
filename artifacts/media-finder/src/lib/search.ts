export type SearchResult = {
  id: string;
  source: "Archive.org" | "Pexels" | "Pixabay" | "Wikimedia";
  type: "video" | "photo";
  title: string;
  thumbnailUrl: string;
  url: string;
  downloadUrl: string;
  qualityBadge: string;
  metadata?: any;
};

export async function searchArchive(query: string, limit: number = 3): Promise<SearchResult[]> {
  try {
    const q = encodeURIComponent(`${query} AND mediatype:movies`);
    const res = await fetch(`https://archive.org/advancedsearch.php?q=${q}&fl[]=identifier,title,description,year,subject,downloads&sort[]=downloads+desc&rows=${limit}&output=json`);
    const data = await res.json();
    console.log("Archive.org API response:", data);
    
    if (!data?.response?.docs) return [];
    
    const results: SearchResult[] = [];
    for (const doc of data.response.docs) {
      // Fetch metadata to find the video file
      try {
        const metaRes = await fetch(`https://archive.org/metadata/${doc.identifier}`);
        const metaData = await metaRes.json();
        
        let bestFile = null;
        let maxSize = 0;
        
        if (metaData?.files) {
          for (const file of metaData.files) {
            if (file.format && (file.format.includes("MPEG4") || file.format.includes("h.264") || file.name.endsWith(".mp4") || file.name.endsWith(".mov"))) {
              const size = parseInt(file.size || "0");
              if (size > maxSize) {
                maxSize = size;
                bestFile = file;
              }
            }
          }
        }
        
        results.push({
          id: doc.identifier,
          source: "Archive.org",
          type: "video",
          title: doc.title || doc.identifier,
          thumbnailUrl: `https://archive.org/services/img/${doc.identifier}`,
          url: `https://archive.org/details/${doc.identifier}`,
          downloadUrl: bestFile ? `https://archive.org/download/${doc.identifier}/${bestFile.name}` : "",
          qualityBadge: bestFile ? (bestFile.format || "MP4") : "Video",
          metadata: {
            year: doc.year,
            downloads: doc.downloads,
            size: maxSize,
          }
        });
      } catch (err) {
        console.error("Error fetching Archive metadata for", doc.identifier, err);
      }
    }
    return results;
  } catch (err) {
    console.error("Archive.org search failed:", err);
    return [];
  }
}

export async function searchPexels(query: string, apiKey: string, limit: number = 3, type: "all" | "video" | "photo" = "all", quality: "1080p+" | "any" = "any"): Promise<SearchResult[]> {
  if (!apiKey) return [];
  const results: SearchResult[] = [];
  
  try {
    if (type === "all" || type === "video") {
      const vRes = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${limit}`, {
        headers: { Authorization: apiKey }
      });
      const vData = await vRes.json();
      console.log("Pexels Video API response:", vData);
      
      if (vData?.videos) {
        for (const v of vData.videos) {
          let bestVideo = v.video_files[0];
          for (const file of v.video_files) {
            if (quality === "1080p+" && file.width >= 1920 && file.height >= 1080) {
              bestVideo = file;
              break;
            } else if (file.width > bestVideo.width) {
              bestVideo = file;
            }
          }
          
          results.push({
            id: `pex_v_${v.id}`,
            source: "Pexels",
            type: "video",
            title: `Video by ${v.user.name}`,
            thumbnailUrl: v.image,
            url: v.url,
            downloadUrl: bestVideo.link,
            qualityBadge: bestVideo.width >= 1920 ? (bestVideo.width >= 3840 ? "4K" : "1080p") : `${bestVideo.height}p`,
            metadata: {
              duration: v.duration,
              author: v.user.name
            }
          });
        }
      }
    }
    
    if (type === "all" || type === "photo") {
      const pRes = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${limit}`, {
        headers: { Authorization: apiKey }
      });
      const pData = await pRes.json();
      console.log("Pexels Photo API response:", pData);
      
      if (pData?.photos) {
        for (const p of pData.photos) {
          if (quality === "1080p+" && Math.min(p.width, p.height) < 2000) continue;
          
          results.push({
            id: `pex_p_${p.id}`,
            source: "Pexels",
            type: "photo",
            title: `Photo by ${p.photographer}`,
            thumbnailUrl: p.src.medium,
            url: p.url,
            downloadUrl: p.src.original,
            qualityBadge: `${p.width}x${p.height}`,
            metadata: { author: p.photographer }
          });
        }
      }
    }
  } catch (err) {
    console.error("Pexels search failed:", err);
  }
  return results.slice(0, limit);
}

export async function searchPixabay(query: string, apiKey: string, limit: number = 3, type: "all" | "video" | "photo" = "all", quality: "1080p+" | "any" = "any"): Promise<SearchResult[]> {
  if (!apiKey) return [];
  const results: SearchResult[] = [];
  
  try {
    if (type === "all" || type === "video") {
      const vRes = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=${limit}`);
      const vData = await vRes.json();
      console.log("Pixabay Video API response:", vData);
      
      if (vData?.hits) {
        for (const v of vData.hits) {
          const videos = v.videos;
          let bestVideo = videos.large || videos.medium || videos.small;
          if (quality === "1080p+" && bestVideo.width < 1920) continue;
          
          results.push({
            id: `pix_v_${v.id}`,
            source: "Pixabay",
            type: "video",
            title: `Video by ${v.user}`,
            thumbnailUrl: `https://i.vimeocdn.com/video/${v.picture_id}_640x360.jpg`,
            url: v.pageURL,
            downloadUrl: bestVideo.url,
            qualityBadge: bestVideo.width >= 3840 ? "4K" : (bestVideo.width >= 1920 ? "1080p" : "HD"),
            metadata: {
              duration: v.duration,
              author: v.user
            }
          });
        }
      }
    }
    
    if (type === "all" || type === "photo") {
      const pRes = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=${limit}`);
      const pData = await pRes.json();
      console.log("Pixabay Photo API response:", pData);
      
      if (pData?.hits) {
        for (const p of pData.hits) {
          if (quality === "1080p+" && Math.min(p.imageWidth, p.imageHeight) < 2000) continue;
          
          results.push({
            id: `pix_p_${p.id}`,
            source: "Pixabay",
            type: "photo",
            title: `Photo by ${p.user}`,
            thumbnailUrl: p.webformatURL,
            url: p.pageURL,
            downloadUrl: p.largeImageURL,
            qualityBadge: `${p.imageWidth}x${p.imageHeight}`,
            metadata: { author: p.user }
          });
        }
      }
    }
  } catch (err) {
    console.error("Pixabay search failed:", err);
  }
  return results.slice(0, limit);
}

export async function searchWikimedia(query: string, limit: number = 3, quality: "1080p+" | "any" = "any"): Promise<SearchResult[]> {
  try {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srnamespace=6&srlimit=${limit}&format=json&origin=*`);
    const data = await res.json();
    console.log("Wikimedia search response:", data);
    
    if (!data?.query?.search) return [];
    
    const results: SearchResult[] = [];
    for (const item of data.query.search) {
      try {
        const infoRes = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(item.title)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json&origin=*`);
        const infoData = await infoRes.json();
        
        const pages = infoData?.query?.pages;
        if (!pages) continue;
        
        const pageId = Object.keys(pages)[0];
        const info = pages[pageId]?.imageinfo?.[0];
        
        if (info) {
          if (quality === "1080p+" && Math.min(info.width, info.height) < 2000) continue;
          
          const license = info.extmetadata?.LicenseShortName?.value || "Unknown";
          const author = info.extmetadata?.Artist?.value ? info.extmetadata.Artist.value.replace(/<[^>]*>?/gm, '') : "Unknown";
          
          results.push({
            id: `wiki_${pageId}`,
            source: "Wikimedia",
            type: info.mime?.startsWith("video") ? "video" : "photo",
            title: item.title.replace("File:", ""),
            thumbnailUrl: info.url,
            url: info.descriptionurl,
            downloadUrl: info.url,
            qualityBadge: `${info.width}x${info.height}`,
            metadata: {
              license,
              author
            }
          });
        }
      } catch (err) {
        console.error("Wikimedia info error for", item.title, err);
      }
    }
    return results;
  } catch (err) {
    console.error("Wikimedia search failed:", err);
    return [];
  }
}
