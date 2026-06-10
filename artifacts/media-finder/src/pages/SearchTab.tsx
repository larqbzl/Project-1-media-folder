import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useSettings } from "@/hooks/useSettings";
import { searchArchive, searchPexels, searchPixabay, searchWikimedia, SearchResult } from "@/lib/search";
import { downloadFile, cleanFilename } from "@/lib/download";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Search as SearchIcon, Play, Download, ExternalLink, Filter } from "lucide-react";

export default function SearchTab() {
  const { settings } = useSettings();
  
  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [filter, setFilter] = useState<"all" | "video" | "photo" | "1080p+" | "2000-2010" | "2010-2015">("all");
  const [results, setResults] = useState<{ [source: string]: SearchResult[] }>({
    "Archive.org": [],
    "Pexels": [],
    "Pixabay": [],
    "Wikimedia": []
  });
  
  const [playing, setPlaying] = useState<string | null>(null);

  const performSearch = async () => {
    if (!query.trim()) return;
    
    setIsSearching(true);
    setResults({ "Archive.org": [], "Pexels": [], "Pixabay": [], "Wikimedia": [] });
    setPlaying(null);
    
    let typeFilter: "all" | "video" | "photo" = "all";
    if (filter === "video" || query.toLowerCase().endsWith("video")) typeFilter = "video";
    if (filter === "photo" || query.toLowerCase().endsWith("photo")) typeFilter = "photo";
    
    let q = query;
    if (filter === "2000-2010") q += " AND year:[2000 TO 2010]";
    if (filter === "2010-2015") q += " AND year:[2010 TO 2015]";

    const quality = filter === "1080p+" ? "1080p+" : settings.defaultQuality;

    try {
      const [archiveRes, pexelsRes, pixabayRes, wikiRes] = await Promise.all([
        typeFilter !== "photo" ? searchArchive(q, settings.resultsPerSource) : Promise.resolve([]),
        searchPexels(query, settings.pexelsKey, settings.resultsPerSource, typeFilter, quality),
        searchPixabay(query, settings.pixabayKey, settings.resultsPerSource, typeFilter, quality),
        typeFilter !== "video" ? searchWikimedia(query, settings.resultsPerSource, quality) : Promise.resolve([])
      ]);
      
      setResults({
        "Archive.org": archiveRes,
        "Pexels": pexelsRes,
        "Pixabay": pixabayRes,
        "Wikimedia": wikiRes
      });
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') performSearch();
  };

  const totalResults = Object.values(results).flat().length;

  const renderCard = (r: SearchResult) => {
    return (
      <Card key={r.id} className="overflow-hidden border-card-border bg-card hover:bg-[#1e1e1e] transition-colors flex flex-col group">
        <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
          {playing === r.id && r.source === "Archive.org" ? (
             <video src={r.downloadUrl} controls autoPlay className="w-full h-full object-contain" />
          ) : playing === r.id && r.type === "video" ? (
             <video src={r.downloadUrl} controls autoPlay className="w-full h-full object-contain" />
          ) : (
             <>
               <img src={r.thumbnailUrl} alt={r.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
               <div className="absolute top-2 right-2 flex gap-2">
                 <Badge variant="secondary" className="bg-black/70 backdrop-blur text-white border-none font-mono tracking-tight">{r.qualityBadge}</Badge>
               </div>
               {r.type === "video" && (
                 <div className="absolute bottom-2 right-2 bg-black/70 backdrop-blur px-2 py-1 rounded text-xs font-mono">
                   {r.metadata?.duration ? `${r.metadata.duration}s` : "VIDEO"}
                 </div>
               )}
               {r.type === "video" && r.downloadUrl && (
                 <button onClick={() => setPlaying(r.id)} className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/40 transition-colors">
                   <div className="w-12 h-12 rounded-full bg-primary/90 flex items-center justify-center text-white shadow-lg">
                     <Play className="w-6 h-6 ml-1" />
                   </div>
                 </button>
               )}
             </>
          )}
        </div>
        
        <div className="p-4 flex flex-col flex-1 gap-4">
          <div>
            <h4 className="font-medium line-clamp-2 text-sm text-foreground/90" title={r.title}>{r.title}</h4>
            {r.source === "Archive.org" && r.metadata?.year && (
              <p className="text-xl font-bold text-primary mt-1">{r.metadata.year}</p>
            )}
            <div className="flex gap-2 mt-2 text-xs text-muted-foreground">
              {r.metadata?.author && <span className="truncate">by {r.metadata.author}</span>}
              {r.metadata?.size && <span>{(r.metadata.size / 1024 / 1024).toFixed(1)}MB</span>}
              {r.metadata?.downloads && <span>{r.metadata.downloads.toLocaleString()} downloads</span>}
            </div>
          </div>
          
          <div className="mt-auto flex flex-col gap-2">
            {r.downloadUrl ? (
              <Button 
                size="sm" 
                className="w-full font-medium" 
                onClick={() => {
                  if (r.source === "Archive.org") {
                    window.open(r.url, "_blank");
                  } else {
                    downloadFile(r.downloadUrl, cleanFilename(r.title, r.type === "video" ? "mp4" : "jpg"));
                  }
                }}
              >
                <Download className="w-4 h-4 mr-2" /> 
                {r.source === "Archive.org" ? "Open Download Page" : (r.type === "video" ? "Download Best Quality" : "Download Full Size")}
              </Button>
            ) : (
               <Button size="sm" variant="outline" className="w-full" asChild>
                 <a href={r.url} target="_blank" rel="noreferrer">
                   <ExternalLink className="w-4 h-4 mr-2" /> Open Page
                 </a>
               </Button>
            )}
            
            {r.source === "Archive.org" && r.downloadUrl && (
              <Button size="sm" variant="outline" className="w-full text-xs h-8" asChild>
                <a href={r.url} target="_blank" rel="noreferrer">
                  <ExternalLink className="w-3 h-3 mr-2" /> Open Details
                </a>
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  const getSourceColor = (source: string) => {
    switch(source) {
      case "Archive.org": return "bg-purple-600";
      case "Pexels": return "bg-green-600";
      case "Pixabay": return "bg-blue-600";
      case "Wikimedia": return "bg-slate-600";
      default: return "bg-primary";
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="sticky top-16 z-40 bg-background/95 backdrop-blur py-4 -mx-4 px-4 border-b border-border space-y-4">
        <div className="flex gap-2 max-w-4xl mx-auto">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input 
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search archival footage, commercials, stock media..."
              className="pl-10 h-12 bg-input/50 border-border text-lg"
            />
          </div>
          <Button onClick={performSearch} className="h-12 px-8 text-base font-bold" disabled={isSearching || !query.trim()}>
            {isSearching ? "Searching..." : "Search"}
          </Button>
        </div>
        
        <div className="flex gap-2 max-w-4xl mx-auto overflow-x-auto pb-2 scrollbar-hide">
          <Filter className="w-4 h-4 text-muted-foreground mr-2 shrink-0 self-center" />
          {["all", "video", "photo", "1080p+", "2000-2010", "2010-2015"].map(f => (
            <Button 
              key={f} 
              variant={filter === f ? "default" : "outline"} 
              size="sm"
              onClick={() => setFilter(f as any)}
              className={`rounded-full shrink-0 ${filter === f ? '' : 'border-border/50 text-muted-foreground hover:text-foreground'}`}
            >
              {f === 'all' ? 'All' : f === 'video' ? 'Video only' : f === 'photo' ? 'Photo only' : f}
            </Button>
          ))}
        </div>
      </div>

      {totalResults > 0 && !isSearching && (
        <div className="text-center text-sm font-medium text-muted-foreground mb-8">
          Found {totalResults} results across 4 sources
        </div>
      )}

      {isSearching ? (
        <div className="space-y-8">
          {["Archive.org", "Pexels", "Pixabay"].map(s => (
            <div key={s} className="space-y-4">
              <Skeleton className="h-8 w-64 bg-card" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1,2,3].map(i => <Skeleton key={i} className="h-72 w-full bg-card" />)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-12">
          {Object.entries(results).map(([source, items]) => {
            if (items.length === 0) return null;
            
            const titles: Record<string, string> = {
              "Archive.org": "📼 ARCHIVE.ORG — Real Commercials & Reviews",
              "Pexels": "🎬 PEXELS — Stock Footage & Photos",
              "Pixabay": "🖼 PIXABAY — Stock Footage & Photos",
              "Wikimedia": "📷 WIKIMEDIA — Press Photos & Documentation"
            };

            return (
              <div key={source} className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both" style={{animationDelay: `${Object.keys(results).indexOf(source) * 100}ms`}}>
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${getSourceColor(source)}`} />
                  <h3 className="text-xl font-bold tracking-tight text-foreground/90">{titles[source]}</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {items.map(renderCard)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
