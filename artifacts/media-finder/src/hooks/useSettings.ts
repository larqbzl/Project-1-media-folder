import { useState, useEffect } from "react";

export type Settings = {
  pexelsKey: string;
  pixabayKey: string;
  defaultQuality: "1080p+" | "any";
  resultsPerSource: number;
  autoModeDefault: boolean;
};

const defaultSettings: Settings = {
  pexelsKey: "",
  pixabayKey: "",
  defaultQuality: "1080p+",
  resultsPerSource: 3,
  autoModeDefault: true,
};

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => {
    const saved = localStorage.getItem("media_finder_settings");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return { ...defaultSettings, ...parsed };
      } catch (e) {
        return defaultSettings;
      }
    }
    // Backward compat check
    const pexelsKey = localStorage.getItem("pexels_api_key") || "";
    const pixabayKey = localStorage.getItem("pixabay_api_key") || "";
    return { ...defaultSettings, pexelsKey, pixabayKey };
  });

  useEffect(() => {
    localStorage.setItem("media_finder_settings", JSON.stringify(settings));
    localStorage.setItem("pexels_api_key", settings.pexelsKey);
    localStorage.setItem("pixabay_api_key", settings.pixabayKey);
  }, [settings]);

  const updateSettings = (updates: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
  };

  return { settings, updateSettings };
}
