"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store/useStore";

/**
 * Overlay theme applier — when the backend's `overlays.theme` config changes,
 * this component sets a `data-overlay-theme` attribute on <html> so CSS can
 * theme the overlays (colors, particle styles, etc.).
 *
 * Themes:
 *   - off:    no overlay styling (clean for OBS)
 *   - cute:   pink/teal neon, heart particles (Rikumi's default aesthetic)
 *   - goth:   purple/candles/moon, dark velvet mood
 *   - cozy:   amber fairy lights, warm
 *   - neon:   cyberpunk pink/cyan, perspective grid
 */
export default function OverlayThemeApplier() {
  const theme = useStore((s) => (s.backendConfig.overlays?.theme as string) ?? "off");
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-overlay-theme", theme);
    }
  }, [theme]);
  return null;
}
