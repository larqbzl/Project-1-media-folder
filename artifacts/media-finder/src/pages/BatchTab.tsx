import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useSettings } from "@/hooks/useSettings";
import { searchArchive, searchPexels, searchPixabay, searchWikimedia, SearchResult } from "@/lib/search";
import { downloadFile, cleanFilename } from "@/lib/download";
import { CheckCircle2, XCircle, Loader2, Play, Download } from "lucide-react";
import { Progress } from "@/components/ui/progress";

type PromptResult = {
  prompt: string;
  status: "pending" | "searching" | "success" | "failed";
  found: SearchResult[];
  downloaded?: SearchResult;
};

export default function BatchTab() {
  const { settings } = useSettings();
  const [text, setText] = useState("");
  const [autoMode, setAutoMode] = useState(settings.autoModeDefault);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<PromptResult[]>([]);
  const [currentPromptIdx, setCurrentPromptIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

  const startBatch = async () => {
    const prompts = text.split('\n').map(p => p.trim()).filter(Boolean);
    if (!prompts.length) return;

    setIsProcessing(true);
    const initialResults: PromptResult[] = prompts.map(p => ({ prompt: p, status: "pending", found: [] }));
    setResults(initialResults);
    setProgress(0);

    for (let i = 0; i < prompts.length; i++) {
      setCurrentPromptIdx(i);
      const prompt = prompts[i];
      
      setResults(prev => prev.map((r, idx) => idx === i ? { ...r, status: "searching" } : r));

      try {
        const quality = settings.defaultQuality;
        const pexelsRes = await searchPexels(prompt, settings.pexelsKey, 3, "all", quality);
        await delay(500);
        const pixabayRes = await searchPixabay(prompt, settings.pixabayKey, 3, "all", quality);
        await delay(500);
        const archiveRes = await searchArchive(prompt, 3);
        await delay(500);
        const wikiRes = await searchWikimedia(prompt, 3, quality);

        const allFound = [...archiveRes, ...pexelsRes, ...pixabayRes, ...wikiRes];
        
        let downloaded: SearchResult | undefined;
        
        if (autoMode && allFound.length > 0) {
          // Priority logic
          const best = 
            allFound.find(r => r.source === "Archive.org" && r.type === "video") ||
            allFound.find(r => r.source === "Pexels" && r.type === "video") ||
            allFound.find(r => r.source === "Pixabay" && r.type === "video") ||
            allFound.find(r => r.source === "Wikimedia" && r.type === "photo") ||
            allFound[0];

          if (best) {
            downloaded = best;
            if (best.source === "Archive.org") {
              window.open(best.url, "_blank");
            } else if (best.downloadUrl) {
              downloadFile(best.downloadUrl, cleanFilename(best.title || prompt, best.type === "video" ? "mp4" : "jpg"));
            }
          }
        }

        setResults(prev => prev.map((r, idx) => idx === i ? { 
          ...r, 
          status: allFound.length > 0 ? "success" : "failed",
          found: allFound,
          downloaded
        } : r));

      } catch (err) {
        setResults(prev => prev.map((r, idx) => idx === i ? { ...r, status: "failed" } : r));
      }

      setProgress(Math.round(((i + 1) / prompts.length) * 100));
      await delay(1500);
    }

    setIsProcessing(false);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="space-y-4">
        <h2 className="text-2xl font-bold text-primary">Batch Processing</h2>
        <Textarea 
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste your prompts here, one per line...&#10;Toyota Camry 2005 commercial video&#10;Subaru Legacy AWD snow driving"
          className="h-48 font-mono bg-input border-border text-sm"
          disabled={isProcessing}
        />
        <div className="flex items-center justify-between bg-card p-4 rounded-lg border border-border">
          <div className="flex items-center space-x-2">
            <Switch 
              id="auto-mode" 
              checked={autoMode} 
              onCheckedChange={setAutoMode}
              disabled={isProcessing}
            />
            <Label htmlFor="auto-mode" className="font-bold text-base cursor-pointer">AUTO MODE</Label>
            <span className="text-xs text-muted-foreground ml-2">Automatically selects and downloads the best result</span>
          </div>
          <Button 
            size="lg" 
            className="w-48 font-bold text-lg h-12" 
            onClick={startBatch}
            disabled={isProcessing || !text.trim()}
          >
            {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5 mr-2" />}
            {isProcessing ? "PROCESSING" : "START BATCH"}
          </Button>
        </div>
      </div>

      {isProcessing && (
        <Card className="p-6 border-primary bg-primary/5">
          <div className="space-y-2 mb-4">
            <div className="flex justify-between text-sm font-medium">
              <span>Processing prompt {currentPromptIdx + 1} of {results.length}</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
          <p className="text-lg font-mono text-primary truncate">
            Now searching: {results[currentPromptIdx]?.prompt}
          </p>
        </Card>
      )}

      {results.length > 0 && (
        <div className="space-y-4 mt-8">
          <h3 className="text-xl font-bold">Results</h3>
          <div className="space-y-2">
            {results.map((r, i) => (
              <Card key={i} className="p-4 border-card-border bg-card">
                <div className="flex items-start gap-3">
                  {r.status === "pending" && <Loader2 className="w-5 h-5 text-muted-foreground shrink-0" />}
                  {r.status === "searching" && <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />}
                  {r.status === "success" && <CheckCircle2 className="w-5 h-5 text-success shrink-0" />}
                  {r.status === "failed" && <XCircle className="w-5 h-5 text-destructive shrink-0" />}
                  
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground">{r.prompt}</p>
                    
                    {r.downloaded && (
                      <div className="mt-2 text-sm text-muted-foreground flex items-center gap-2 bg-black/20 p-2 rounded inline-flex max-w-full">
                        <Download className="w-4 h-4 text-success" />
                        <span className="truncate">Downloaded: [{r.downloaded.source}] {r.downloaded.title}</span>
                      </div>
                    )}
                    
                    {r.status === "failed" && (
                      <div className="mt-2 text-sm text-warning">
                        Nothing found. Try simplifying the prompt.
                      </div>
                    )}
                    
                    {r.found.length > 0 && !autoMode && (
                      <div className="mt-4 text-sm text-primary cursor-pointer hover:underline">
                        ▶ Show {r.found.length} results found
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
