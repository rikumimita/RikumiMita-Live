"use client";

import { useStore } from "@/lib/store/useStore";

const PRESETS: { name: string; hex: string }[] = [
  { name: "Green", hex: "#00FF00" },
  { name: "Blue", hex: "#0000FF" },
  { name: "Magenta", hex: "#FF00FF" },
  { name: "Black", hex: "#000000" },
  { name: "White", hex: "#FFFFFF" },
];

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 255, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbToHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("").toUpperCase();

export default function GreenscreenPicker() {
  const chroma = useStore((s) => s.chromaColor);
  const setChroma = useStore((s) => s.setChroma);
  const setBackground = useStore((s) => s.setBackground);
  const background = useStore((s) => s.background);
  const [r, g, b] = hexToRgb(chroma);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg border border-white/20" style={{ background: chroma }} />
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(chroma) ? chroma : "#00FF00"}
          onChange={(e) => setChroma(e.target.value.toUpperCase())}
          className="h-10 w-12 cursor-pointer rounded bg-transparent"
          aria-label="Chroma color"
        />
        <input
          value={chroma}
          onChange={(e) => setChroma(e.target.value)}
          className="w-28 rounded-lg bg-black/30 px-2 py-1 font-mono text-sm text-white outline-none ring-1 ring-white/10 focus:ring-ui-pink"
          aria-label="Chroma hex"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.hex}
            onClick={() => setChroma(p.hex)}
            className="flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-xs text-white/80 ring-1 ring-white/10 hover:ring-ui-pink"
          >
            <span className="h-3 w-3 rounded-full border border-white/30" style={{ background: p.hex }} />
            {p.name}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        {(["R", "G", "B"] as const).map((label, i) => {
          const val = [r, g, b][i];
          return (
            <div key={label} className="flex items-center gap-2 text-xs">
              <span className="w-4 text-white/60">{label}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={val}
                onChange={(e) => {
                  const next: [number, number, number] = [r, g, b];
                  next[i] = Number(e.target.value);
                  setChroma(rgbToHex(next[0], next[1], next[2]));
                }}
                className="flex-1 accent-ui-pink"
              />
              <span className="w-8 text-right font-mono text-white/70">{val}</span>
            </div>
          );
        })}
      </div>

      {background !== "greenscreen" && (
        <button
          onClick={() => setBackground("greenscreen")}
          className="w-full rounded-lg bg-ui-pink/20 px-3 py-2 text-sm text-ui-pink ring-1 ring-ui-pink/40 hover:bg-ui-pink/30"
        >
          Switch to greenscreen
        </button>
      )}
    </div>
  );
}
