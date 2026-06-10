import { useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, XCircle } from "lucide-react";

export default function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const { toast } = useToast();
  
  const [showPexels, setShowPexels] = useState(false);
  const [showPixabay, setShowPixabay] = useState(false);

  const testPexels = async () => {
    try {
      const res = await fetch("https://api.pexels.com/v1/search?query=test&per_page=1", {
        headers: { Authorization: settings.pexelsKey }
      });
      if (res.ok) {
        toast({ title: "✅ Pexels key valid", className: "bg-success text-white border-none" });
      } else {
        toast({ title: "❌ Pexels key invalid", variant: "destructive" });
      }
    } catch {
      toast({ title: "❌ Pexels key invalid", variant: "destructive" });
    }
  };

  const testPixabay = async () => {
    try {
      const res = await fetch(`https://pixabay.com/api/?key=${settings.pixabayKey}&q=test&per_page=1`);
      if (res.ok) {
        const data = await res.json();
        if (!data.error) {
          toast({ title: "✅ Pixabay key valid", className: "bg-success text-white border-none" });
          return;
        }
      }
      toast({ title: "❌ Pixabay key invalid", variant: "destructive" });
    } catch {
      toast({ title: "❌ Pixabay key invalid", variant: "destructive" });
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div>
        <h2 className="text-2xl font-bold mb-2">Settings</h2>
        <p className="text-muted-foreground text-sm">Configure your API keys and default behaviors.</p>
      </div>

      <div className="space-y-6">
        <Card className="p-6 border-card-border bg-card">
          <h3 className="text-lg font-semibold mb-4 text-primary">API Keys</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between mb-2 text-sm">
                <label className="font-medium">Pexels API Key</label>
                <a href="https://pexels.com/api" target="_blank" rel="noreferrer" className="text-primary hover:underline">Get free key → pexels.com/api</a>
              </div>
              <div className="flex gap-2">
                <Input 
                  type={showPexels ? "text" : "password"} 
                  value={settings.pexelsKey} 
                  onChange={(e) => updateSettings({ pexelsKey: e.target.value })}
                  placeholder="Enter Pexels key"
                  className="bg-input border-border focus-visible:ring-primary"
                />
                <Button variant="outline" onClick={() => setShowPexels(!showPexels)}>{showPexels ? 'Hide' : 'Show'}</Button>
                <Button onClick={testPexels}>Test</Button>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-2 text-sm">
                <label className="font-medium">Pixabay API Key</label>
                <a href="https://pixabay.com/api" target="_blank" rel="noreferrer" className="text-primary hover:underline">Get free key → pixabay.com/api</a>
              </div>
              <div className="flex gap-2">
                <Input 
                  type={showPixabay ? "text" : "password"} 
                  value={settings.pixabayKey} 
                  onChange={(e) => updateSettings({ pixabayKey: e.target.value })}
                  placeholder="Enter Pixabay key"
                  className="bg-input border-border focus-visible:ring-primary"
                />
                <Button variant="outline" onClick={() => setShowPixabay(!showPixabay)}>{showPixabay ? 'Hide' : 'Show'}</Button>
                <Button onClick={testPixabay}>Test</Button>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6 border-card-border bg-card">
          <h3 className="text-lg font-semibold mb-4 text-primary">Search Preferences</h3>
          
          <div className="space-y-6">
            <div>
              <label className="font-medium text-sm block mb-2">Default Quality Filter</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="radio" 
                    checked={settings.defaultQuality === "1080p+"} 
                    onChange={() => updateSettings({ defaultQuality: "1080p+" })}
                    className="accent-primary"
                  />
                  <span>1080p minimum</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="radio" 
                    checked={settings.defaultQuality === "any"} 
                    onChange={() => updateSettings({ defaultQuality: "any" })}
                    className="accent-primary"
                  />
                  <span>Any quality</span>
                </label>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-2 text-sm">
                <label className="font-medium">Results Per Source</label>
                <span className="text-muted-foreground">{settings.resultsPerSource} items</span>
              </div>
              <input 
                type="range" 
                min="1" max="5" 
                value={settings.resultsPerSource} 
                onChange={(e) => updateSettings({ resultsPerSource: parseInt(e.target.value) })}
                className="w-full accent-primary"
              />
            </div>

            <div className="flex items-center justify-between">
              <label className="font-medium text-sm">Auto-mode Default</label>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={settings.autoModeDefault} 
                  onChange={(e) => updateSettings({ autoModeDefault: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
          </div>
        </Card>

        <div className="text-center text-sm text-muted-foreground">
          <p>Files download to your browser's default Downloads folder</p>
        </div>
      </div>
    </div>
  );
}
