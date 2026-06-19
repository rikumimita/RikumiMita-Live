"use client";

import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import { CAMERA_ANGLES } from "@/lib/types";

export type PanelId = "none" | "settings" | "motions" | "simulator" | "dance" | "camera" | "alerts" | "overlays";

const Btn = ({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) => (
  <button
    onClick={onClick}
    title={title}
    className={`rounded-lg px-2.5 py-1.5 text-sm transition ${
      active ? "bg-ui-pink/30 text-ui-pink ring-1 ring-ui-pink/50" : "text-white/80 hover:bg-white/10"
    }`}
  >
    {children}
  </button>
);

/**
 * Main control bar — bottom of screen. Always visible by default.
 *
 * Per the spec: the autonomous host button has been REMOVED from this bar —
 * it's now a toggle in Settings → Hermes. The current topic shows in the
 * TopicBar above this bar.
 */
export default function ControlsBar({
  activePanel,
  onOpen,
}: {
  activePanel: PanelId;
  onOpen: (p: PanelId) => void;
}) {
  const toggleOverlays = useStore((s) => s.toggleOverlays);
  const cycleBackground = useStore((s) => s.cycleBackground);
  const background = useStore((s) => s.background);
  const muted = useStore((s) => s.backendConfig.tts?.muted as boolean ?? false);
  const volume = useStore((s) => (s.backendConfig.tts?.volume as number) ?? 1);
  const connected = useStore((s) => s.connected);
  const cameraAngle = useStore((s) => s.cameraAngle);
  const freeCamera = useStore((s) => s.freeCamera);

  const toggle = (p: PanelId) => onOpen(activePanel === p ? "none" : p);

  const setVolume = (v: number) => {
    fetch("/api/config/tts.volume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ tts: { volume: v } });
  };

  const toggleMute = () => {
    const newMuted = !muted;
    fetch("/api/config/tts.muted", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newMuted),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ tts: { muted: newMuted } });
  };

  return (
    <div className="glass pointer-events-auto flex items-center gap-1 rounded-2xl px-2 py-1.5 shadow-2xl ring-1 ring-white/10">
      {/* Brand + connection status */}
      <div className="flex items-center gap-2 pl-1 pr-2">
        <span className="text-base">💖</span>
        <span className="text-sm font-bold text-ui-pink text-glow">Rikumi Mita</span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[0.55rem] uppercase tracking-wide ${
            connected ? "bg-ui-teal/15 text-ui-teal" : "bg-amber-400/15 text-amber-300"
          }`}
          title={connected ? "Connected to backend" : "Connecting to backend…"}
        >
          {connected ? "● live" : "● connecting"}
        </span>
      </div>

      <span className="h-5 w-px bg-white/10" />

      {/* Panel buttons */}
      <Btn active={activePanel === "overlays"} onClick={() => toggle("overlays")} title="Overlays">
        🎨
      </Btn>
      <Btn active={activePanel === "camera"} onClick={() => toggle("camera")} title="Camera">
        🎥
      </Btn>
      <Btn active={activePanel === "alerts"} onClick={() => toggle("alerts")} title="Alerts">
        🔔
      </Btn>
      <Btn active={activePanel === "dance"} onClick={() => toggle("dance")} title="MMD Dances">
        💃
      </Btn>
      <Btn active={activePanel === "motions"} onClick={() => toggle("motions")} title="Motions">
        🎛
      </Btn>
      <Btn active={activePanel === "simulator"} onClick={() => toggle("simulator")} title="Streaming event simulator">
        🎬
      </Btn>
      <Btn active={activePanel === "settings"} onClick={() => toggle("settings")} title="Settings">
        ⚙
      </Btn>

      <span className="h-5 w-px bg-white/10" />

      {/* Quick toggles */}
      <Btn onClick={cycleBackground} title={`Cycle background — ${background}`}>
        🖼
      </Btn>
      <Btn onClick={toggleOverlays} title="Hide overlays / clean output (Ctrl+Shift+O)">
        👁
      </Btn>

      <span className="h-5 w-px bg-white/10" />

      {/* Camera angle quick-select */}
      <div className="flex items-center gap-0.5">
        <span className="px-0.5 text-xs text-white/40">🎥</span>
        {CAMERA_ANGLES.map((a) => (
          <button
            key={a}
            onClick={() => runtime.setCamera(a)}
            title={`Camera: ${a}`}
            className={`rounded px-1.5 py-1 text-[0.62rem] uppercase transition ${
              !freeCamera && cameraAngle === a ? "bg-ui-teal/25 text-ui-teal" : "text-white/60 hover:bg-white/10"
            }`}
          >
            {a[0]}
          </button>
        ))}
        <button
          onClick={() => runtime.setFreeCamera(!freeCamera)}
          title={freeCamera ? "Free camera ON — click to disable" : "Enable free camera (drag-orbit)"}
          className={`rounded px-1.5 py-1 text-[0.62rem] uppercase transition ${
            freeCamera ? "bg-ui-pink/25 text-ui-pink" : "text-white/60 hover:bg-white/10"
          }`}
        >
          🎮
        </button>
      </div>

      <span className="h-5 w-px bg-white/10" />

      {/* Volume */}
      <div className="flex items-center gap-1">
        <button
          onClick={toggleMute}
          title={muted ? "Unmute" : "Mute"}
          className="rounded-lg px-2.5 py-1.5 text-sm text-white/80 hover:bg-white/10"
        >
          {muted ? "🔇" : "🔊"}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="w-16 accent-ui-pink"
          title="Volume"
        />
      </div>
    </div>
  );
}
