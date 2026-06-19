"use client";

import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";
import { OVERLAY_THEMES, type OverlayTheme } from "@/lib/types";
import PanelShell from "./PanelShell";

/**
 * Overlays panel — toggle the visibility of every overlay element except the
 * main bar (which is always visible). Also pick an overlay theme: off (default
 * for OBS), cute, goth, cozy, neon.
 *
 * Each toggle updates the frontend's local settings + pushes the change to the
 * backend's JSON config so it persists across sessions and is queryable via
 * the API.
 */
export default function OverlaysPanel({ onClose }: { onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const overlayTheme = (useStore((s) => s.backendConfig.overlays?.theme) ?? "off") as OverlayTheme;

  const setOverlayTheme = (theme: OverlayTheme) => {
    // Push to backend
    fetch("/api/config/overlays.theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(theme),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ overlays: { theme } });
  };

  const toggle = (key: keyof typeof settings, val: boolean) => {
    update({ [key]: !val });
    // Map the frontend setting key to the backend overlays config key
    const map: Record<string, string> = {
      showTopHud: "show_top_hud",
      showChatPanel: "show_chat",
      showCornerCam: "show_corner_cam",
      showVoiceIndicator: "show_voice_indicator",
      showEventPopups: "show_event_popups",
    };
    const beKey = map[key as string];
    if (beKey) {
      fetch("/api/config/overlays." + beKey, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(!val),
      }).catch(() => {});
      useStore.getState().applyBackendConfig({ overlays: { [beKey]: !val } });
    }
  };

  return (
    <PanelShell title="🎨 Overlays" onClose={onClose} className="w-[320px]">
      {/* Overlay theme */}
      <Section title="Theme">
        <div className="flex flex-wrap gap-1.5">
          {OVERLAY_THEMES.map((t) => (
            <button
              key={t}
              onClick={() => setOverlayTheme(t)}
              className={`rounded-lg px-2 py-1 text-xs capitalize ring-1 transition ${
                overlayTheme === t
                  ? "bg-ui-pink/25 text-ui-pink ring-ui-pink/50"
                  : "bg-white/5 text-white/75 ring-white/10 hover:bg-white/10"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="mt-1 text-[0.65rem] text-white/45">
          'off' = clean for OBS. 'goth' = purple/candles/moon. 'cute' = pink/teal neon.
        </div>
      </Section>

      {/* Per-element visibility */}
      <Section title="Elements (hide any)">
        <Toggle
          label="Top HUD (LIVE + clock)"
          on={settings.showTopHud}
          onClick={() => toggle("showTopHud", settings.showTopHud)}
        />
        <Toggle
          label="Chat panel"
          on={settings.showChatPanel}
          onClick={() => toggle("showChatPanel", settings.showChatPanel)}
        />
        <Toggle
          label="Corner cam (facecam)"
          on={settings.showCornerCam}
          onClick={() => toggle("showCornerCam", settings.showCornerCam)}
        />
        <Toggle
          label="Voice indicator"
          on={settings.showVoiceIndicator}
          onClick={() => toggle("showVoiceIndicator", settings.showVoiceIndicator)}
        />
        <Toggle
          label="Event popups (alerts)"
          on={settings.showEventPopups}
          onClick={() => toggle("showEventPopups", settings.showEventPopups)}
        />
        <Toggle
          label="Zachary Binx 🐱"
          on={settings.showZachary}
          onClick={() => toggle("showZachary", settings.showZachary)}
        />
        <Toggle
          label="Debug overlay"
          on={settings.showDebug}
          onClick={() => toggle("showDebug", settings.showDebug)}
        />
      </Section>

      <Section title="Note">
        <div className="text-[0.65rem] text-white/45">
          The main control bar at the bottom is always visible. Hide everything
          (including the main bar) with Esc or Ctrl+Shift+O.
        </div>
      </Section>
    </PanelShell>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-b border-white/10 py-3 last:border-0">
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ui-pink">{title}</h3>
    <div className="space-y-2 text-sm">{children}</div>
  </section>
);

const Toggle = ({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) => (
  <label className="flex items-center justify-between gap-3">
    <span className="text-white/75">{label}</span>
    <button
      onClick={onClick}
      className={`relative h-5 w-9 rounded-full transition ${on ? "bg-ui-pink" : "bg-white/20"}`}
      role="switch"
      aria-checked={on}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${on ? "left-4" : "left-0.5"}`} />
    </button>
  </label>
);
