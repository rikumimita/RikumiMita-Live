"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store/useStore";

/**
 * Global keyboard shortcuts:
 *   Esc                → if overlays are hidden, bring back the bottom bar + overlays.
 *                        If overlays are visible, hide everything (bottom bar + overlays)
 *                        for clean OBS output.
 *   Ctrl+Shift+O       → same as Esc (toggle everything)
 *   Ctrl+Shift+D       → toggle debug mode
 *   Ctrl+Shift+B       → cycle background
 *   Alt + ↑/↓ (or →/←) → camera zoom in/out
 *   Ctrl + Arrows      → pan the camera (X/Y)
 */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();

      if (e.key === "Escape") {
        e.preventDefault();
        // Escape toggles between "everything visible" and "everything hidden".
        // When hidden, Escape brings the bottom bar + overlays back.
        // When visible, Escape hides the bottom bar + overlays for clean OBS output.
        s.toggleOverlays();
        return;
      }

      // Alt + arrows → zoom
      if (e.altKey && e.key.startsWith("Arrow")) {
        e.preventDefault();
        s.adjustZoom(e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.12 : -0.12);
        return;
      }

      // Ctrl (no shift) + arrows → pan
      if (e.ctrlKey && !e.shiftKey && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = 0.08;
        if (e.key === "ArrowLeft") s.adjustPan(-d, 0);
        else if (e.key === "ArrowRight") s.adjustPan(d, 0);
        else if (e.key === "ArrowUp") s.adjustPan(0, -d);
        else if (e.key === "ArrowDown") s.adjustPan(0, d);
        return;
      }

      if (e.ctrlKey && e.shiftKey) {
        if (e.code === "KeyO") {
          e.preventDefault();
          s.toggleOverlays();
        } else if (e.code === "KeyD") {
          e.preventDefault();
          s.toggleDebug();
        } else if (e.code === "KeyB") {
          e.preventDefault();
          s.cycleBackground();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
