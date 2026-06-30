import { useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Loader2,
  KeyRound,
  Trash2,
} from "lucide-react";

export default function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const { toast } = useToast();

  const [pexelsInput, setPexelsInput] = useState("");
  const [pixabayInput, setPixabayInput] = useState("");
  const [dfsLoginInput, setDfsLoginInput] = useState("");
  const [dfsPasswordInput, setDfsPasswordInput] = useState("");

  const [showPexels, setShowPexels] = useState(false);
  const [showPixabay, setShowPixabay] = useState(false);
  const [showDfsPassword, setShowDfsPassword] = useState(false);

  const [savingPexels, setSavingPexels] = useState(false);
  const [savingPixabay, setSavingPixabay] = useState(false);
  const [savingDfs, setSavingDfs] = useState(false);

  const [testingPexels, setTestingPexels] = useState(false);
  const [testingPixabay, setTestingPixabay] = useState(false);
  const [testingDfs, setTestingDfs] = useState(false);

  const savePexels = async () => {
    if (!pexelsInput.trim()) return;
    setSavingPexels(true);
    try {
      const r = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pexelsKey: pexelsInput.trim() }),
      });
      const data = await r.json();
      if (r.ok) {
        updateSettings({ pexelsKeySet: data.pexelsSet });
        setPexelsInput("");
        toast({ title: "Pexels key saved" });
      } else {
        toast({ title: "Failed to save Pexels key", variant: "destructive" });
      }
    } catch {
      toast({ title: "Server unreachable", variant: "destructive" });
    } finally {
      setSavingPexels(false);
    }
  };

  const savePixabay = async () => {
    if (!pixabayInput.trim()) return;
    setSavingPixabay(true);
    try {
      const r = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pixabayKey: pixabayInput.trim() }),
      });
      const data = await r.json();
      if (r.ok) {
        updateSettings({ pixabayKeySet: data.pixabaySet });
        setPixabayInput("");
        toast({ title: "Pixabay key saved" });
      } else {
        toast({ title: "Failed to save Pixabay key", variant: "destructive" });
      }
    } catch {
      toast({ title: "Server unreachable", variant: "destructive" });
    } finally {
      setSavingPixabay(false);
    }
  };

  const saveDataForSeo = async () => {
    if (!dfsLoginInput.trim() || !dfsPasswordInput.trim()) {
      toast({ title: "Both Login and Password are required", variant: "destructive" });
      return;
    }
    setSavingDfs(true);
    try {
      const r = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataForSeoLogin: dfsLoginInput.trim(),
          dataForSeoPassword: dfsPasswordInput.trim(),
        }),
      });
      const data = await r.json();
      if (r.ok) {
        updateSettings({ dataForSeoKeySet: data.dataForSeoSet });
        setDfsLoginInput("");
        setDfsPasswordInput("");
        toast({ title: "DataForSEO credentials saved" });
      } else {
        toast({ title: "Failed to save DataForSEO credentials", variant: "destructive" });
      }
    } catch {
      toast({ title: "Server unreachable", variant: "destructive" });
    } finally {
      setSavingDfs(false);
    }
  };

  const clearKey = async (which: "pexels" | "pixabay" | "dataforseo") => {
    try {
      const r = await fetch(`/api/keys?which=${which}`, { method: "DELETE" });
      if (r.ok) {
        if (which === "pexels") updateSettings({ pexelsKeySet: false });
        else if (which === "pixabay") updateSettings({ pixabayKeySet: false });
        else updateSettings({ dataForSeoKeySet: false });
        const labels: Record<string, string> = { pexels: "Pexels", pixabay: "Pixabay", dataforseo: "DataForSEO" };
        toast({ title: `${labels[which]} key cleared` });
      }
    } catch {
      toast({ title: "Server unreachable", variant: "destructive" });
    }
  };

  const testPexels = async () => {
    setTestingPexels(true);
    try {
      const r = await fetch("/api/proxy/pexels/test");
      const data = await r.json();
      if (data.valid) {
        toast({ title: "✅ Pexels key valid" });
      } else {
        toast({ title: "❌ Pexels key invalid", description: data.reason || `Status ${data.status}`, variant: "destructive" });
      }
    } catch {
      toast({ title: "❌ Test failed — server unreachable", variant: "destructive" });
    } finally {
      setTestingPexels(false);
    }
  };

  const testPixabay = async () => {
    setTestingPixabay(true);
    try {
      const r = await fetch("/api/proxy/pixabay/test");
      const data = await r.json();
      if (data.valid) {
        toast({ title: "✅ Pixabay key valid" });
      } else {
        toast({ title: "❌ Pixabay key invalid", description: data.reason || `Status ${data.status}`, variant: "destructive" });
      }
    } catch {
      toast({ title: "❌ Test failed — server unreachable", variant: "destructive" });
    } finally {
      setTestingPixabay(false);
    }
  };

  const testDataForSeo = async () => {
    setTestingDfs(true);
    try {
      const r = await fetch("/api/proxy/dataforseo-images/test");
      const data = await r.json();
      if (data.valid) {
        toast({ title: "✅ DataForSEO credentials valid", description: `Got ${data.items} images in test query` });
      } else {
        toast({ title: "❌ DataForSEO test failed", description: data.reason || `Status ${data.status}`, variant: "destructive" });
      }
    } catch {
      toast({ title: "❌ Test failed — server unreachable", variant: "destructive" });
    } finally {
      setTestingDfs(false);
    }
  };

  const KeyStatusBadge = ({ set }: { set: boolean }) =>
    set ? (
      <span className="flex items-center gap-1 text-green-400 text-xs font-medium">
        <CheckCircle2 className="w-3.5 h-3.5" /> Saved
      </span>
    ) : (
      <span className="flex items-center gap-1 text-muted-foreground text-xs">
        <XCircle className="w-3.5 h-3.5" /> Not set
      </span>
    );

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div>
        <h2 className="text-2xl font-bold mb-1">Settings</h2>
        <p className="text-muted-foreground text-sm">
          API keys are stored on the server — never sent back to the browser.
        </p>
      </div>

      {/* API Keys */}
      <Card className="p-6 border-[#2a2a2a] bg-[#141414]">
        <div className="flex items-center gap-2 mb-5">
          <KeyRound className="w-4 h-4 text-[#e85d04]" />
          <h3 className="text-lg font-semibold text-[#e85d04]">API Keys</h3>
        </div>

        <div className="space-y-6">

          {/* Pexels */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="font-medium text-sm">Pexels API Key</label>
                <KeyStatusBadge set={settings.pexelsKeySet} />
              </div>
              <a href="https://pexels.com/api" target="_blank" rel="noreferrer" className="text-[#e85d04] text-xs hover:underline">
                Get free key →
              </a>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showPexels ? "text" : "password"}
                  value={pexelsInput}
                  onChange={(e) => setPexelsInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") savePexels(); }}
                  placeholder={settings.pexelsKeySet ? "Enter new key to replace…" : "Paste your Pexels key here"}
                  className="pr-10 bg-[#1e1e1e] border-[#2a2a2a]"
                />
                <button type="button" onClick={() => setShowPexels((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPexels ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <Button onClick={savePexels} disabled={savingPexels || !pexelsInput.trim()} className="bg-[#e85d04] hover:bg-[#c84e03] text-white border-none">
                {savingPexels ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
              </Button>
              {settings.pexelsKeySet && (
                <Button variant="outline" onClick={testPexels} disabled={testingPexels} className="border-[#2a2a2a]">
                  {testingPexels ? <Loader2 className="w-4 h-4 animate-spin" /> : "Test"}
                </Button>
              )}
              {settings.pexelsKeySet && (
                <Button variant="ghost" size="icon" onClick={() => clearKey("pexels")} className="text-muted-foreground hover:text-red-400" title="Clear key">
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Pixabay */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="font-medium text-sm">Pixabay API Key</label>
                <KeyStatusBadge set={settings.pixabayKeySet} />
              </div>
              <a href="https://pixabay.com/api/docs/" target="_blank" rel="noreferrer" className="text-[#e85d04] text-xs hover:underline">
                Get free key →
              </a>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showPixabay ? "text" : "password"}
                  value={pixabayInput}
                  onChange={(e) => setPixabayInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") savePixabay(); }}
                  placeholder={settings.pixabayKeySet ? "Enter new key to replace…" : "Paste your Pixabay key here"}
                  className="pr-10 bg-[#1e1e1e] border-[#2a2a2a]"
                />
                <button type="button" onClick={() => setShowPixabay((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPixabay ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <Button onClick={savePixabay} disabled={savingPixabay || !pixabayInput.trim()} className="bg-[#e85d04] hover:bg-[#c84e03] text-white border-none">
                {savingPixabay ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
              </Button>
              {settings.pixabayKeySet && (
                <Button variant="outline" onClick={testPixabay} disabled={testingPixabay} className="border-[#2a2a2a]">
                  {testingPixabay ? <Loader2 className="w-4 h-4 animate-spin" /> : "Test"}
                </Button>
              )}
              {settings.pixabayKeySet && (
                <Button variant="ghost" size="icon" onClick={() => clearKey("pixabay")} className="text-muted-foreground hover:text-red-400" title="Clear key">
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

          {/* DataForSEO */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="font-medium text-sm">DataForSEO Google Images</label>
                <KeyStatusBadge set={settings.dataForSeoKeySet} />
              </div>
              <a href="https://app.dataforseo.com/register" target="_blank" rel="noreferrer" className="text-[#e85d04] text-xs hover:underline">
                Get account →
              </a>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Uses{" "}
              <a href="https://docs.dataforseo.com/v3/serp/google/images/live/advanced/" target="_blank" rel="noreferrer" className="text-[#e85d04] hover:underline">
                DataForSEO SERP API (Live · Advanced)
              </a>
              . Login and Password are from your DataForSEO account (Basic Auth). Pay-per-use pricing.
            </p>
            <div className="space-y-2">
              <Input
                type="text"
                value={dfsLoginInput}
                onChange={(e) => setDfsLoginInput(e.target.value)}
                placeholder={settings.dataForSeoKeySet ? "Enter new Login to replace…" : "DataForSEO Login (email)"}
                className="bg-[#1e1e1e] border-[#2a2a2a]"
              />
              <div className="relative">
                <Input
                  type={showDfsPassword ? "text" : "password"}
                  value={dfsPasswordInput}
                  onChange={(e) => setDfsPasswordInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveDataForSeo(); }}
                  placeholder={settings.dataForSeoKeySet ? "Enter new Password to replace…" : "DataForSEO Password"}
                  className="pr-10 bg-[#1e1e1e] border-[#2a2a2a]"
                />
                <button type="button" onClick={() => setShowDfsPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showDfsPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={saveDataForSeo}
                disabled={savingDfs || !dfsLoginInput.trim() || !dfsPasswordInput.trim()}
                className="bg-[#e85d04] hover:bg-[#c84e03] text-white border-none"
              >
                {savingDfs ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
              </Button>
              {settings.dataForSeoKeySet && (
                <Button variant="outline" onClick={testDataForSeo} disabled={testingDfs} className="border-[#2a2a2a]">
                  {testingDfs ? <Loader2 className="w-4 h-4 animate-spin" /> : "Test"}
                </Button>
              )}
              {settings.dataForSeoKeySet && (
                <Button variant="ghost" size="icon" onClick={() => clearKey("dataforseo")} className="text-muted-foreground hover:text-red-400" title="Clear credentials">
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

        </div>
      </Card>

      {/* Search Preferences */}
      <Card className="p-6 border-[#2a2a2a] bg-[#141414]">
        <h3 className="text-lg font-semibold mb-5 text-[#e85d04]">Search Preferences</h3>
        <div className="space-y-6">
          <div>
            <label className="font-medium text-sm block mb-2">Default Quality Filter</label>
            <div className="flex gap-4">
              {(["1080p+", "any"] as const).map((q) => (
                <label key={q} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={settings.defaultQuality === q}
                    onChange={() => updateSettings({ defaultQuality: q })}
                    className="accent-[#e85d04]"
                  />
                  <span className="text-sm">{q === "1080p+" ? "1080p minimum" : "Any quality"}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-2 text-sm">
              <label className="font-medium">Results Per Source</label>
              <span className="text-muted-foreground">{settings.resultsPerSource} items</span>
            </div>
            <input
              type="range"
              min="1"
              max="5"
              value={settings.resultsPerSource}
              onChange={(e) => updateSettings({ resultsPerSource: parseInt(e.target.value) })}
              className="w-full accent-[#e85d04]"
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>1</span><span>5</span>
            </div>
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
              <div className="w-11 h-6 bg-[#2a2a2a] rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#e85d04]" />
            </label>
          </div>
        </div>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Files download to your browser's default Downloads folder
      </p>
    </div>
  );
}
