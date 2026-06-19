"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";
import type { BackgroundTheme } from "@/lib/types";
import Particles from "./Particles";

/**
 * Full-bleed scene behind Rikumi. Themed rooms are CSS/SVG (gradients, neon glow,
 * particles); greenscreen is a solid configurable chroma; custom loads an image or
 * video. Switching themes crossfades via AnimatePresence.
 */
export default function Background() {
  const background = useStore((s) => s.background);
  const chroma = useStore((s) => s.chromaColor);
  const customUrl = useStore((s) => s.customBackgroundUrl);
  const customType = useStore((s) => s.customBackgroundType);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <AnimatePresence mode="sync">
        <motion.div
          key={background + (background === "greenscreen" ? chroma : "")}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7 }}
        >
          <Scene theme={background} chroma={chroma} customUrl={customUrl} customType={customType} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Scene({
  theme,
  chroma,
  customUrl,
  customType,
}: {
  theme: BackgroundTheme;
  chroma: string;
  customUrl: string | null;
  customType: "image" | "video" | null;
}) {
  switch (theme) {
    case "transparent":
      // Fully transparent — for OBS browser source compositing.
      return <div className="absolute inset-0" style={{ background: "transparent" }} />;
    case "bedroom":
      return <Bedroom />;
    case "studio":
      return <Studio />;
    case "goth":
      return <Goth />;
    case "cozy":
      return <Cozy />;
    case "neon":
      return <Neon />;
    case "greenscreen":
      return <div className="absolute inset-0" style={{ background: chroma }} />;
    case "custom":
      return <Custom url={customUrl} type={customType} />;
    default:
      return <div className="absolute inset-0" style={{ background: "transparent" }} />;
  }
}

// ── shared bits ──
const Glow = ({ className, color }: { className: string; color: string }) => (
  <div
    className={`absolute rounded-full blur-3xl animate-neon-pulse ${className}`}
    style={{ background: color }}
  />
);
const Shelf = ({ y, items }: { y: string; items: string[] }) => (
  <div className="absolute left-6 flex items-end gap-2" style={{ top: y }}>
    <div className="absolute -bottom-2 h-2 w-44 rounded bg-black/40" />
    {items.map((c, i) => (
      <div key={i} className="rounded-sm" style={{ width: 16, height: 20 + (i % 3) * 8, background: c }} />
    ))}
  </div>
);

// ── BEDROOM (default — softly glowing) ──
// Rikumi's canon bedroom: anime figures, neon lights, synth setup, Zachary's shelf.
function Bedroom() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: "radial-gradient(120% 90% at 50% 10%, #3a2350 0%, #241634 55%, #160e22 100%)" }}
    >
      <Glow className="-left-20 top-10 h-72 w-72" color="rgba(255,126,182,0.30)" />
      <Glow className="right-0 top-1/3 h-80 w-80" color="rgba(63,217,208,0.18)" />
      {/* Window with night sky */}
      <div className="absolute right-10 top-10 h-48 w-40 rounded-lg border border-white/10 bg-gradient-to-b from-[#2b3b6b] to-[#101830] shadow-[0_0_40px_rgba(80,120,255,0.25)] overflow-hidden">
        <div className="absolute left-1/2 top-0 h-full w-px bg-white/10" />
        <div className="absolute top-1/2 h-px w-full bg-white/10" />
        {/* stars */}
        {[[20, 30], [60, 50], [90, 25], [40, 70], [110, 60]].map(([x, y], i) => (
          <div key={i} className="absolute h-0.5 w-0.5 rounded-full bg-white/80" style={{ left: x, top: y }} />
        ))}
        {/* moon */}
        <div className="absolute right-3 top-3 h-3 w-3 rounded-full bg-white/70 blur-[1px]" />
      </div>
      {/* Neon sign — Rikumi's signature */}
      <div className="absolute left-10 top-6 text-2xl font-bold text-ui-pink text-glow animate-neon-pulse">♡ rikumi ♡</div>
      {/* Anime figure shelf */}
      <Shelf y="28%" items={["#ff7eb6", "#3fd9d0", "#a06bff", "#ffd166", "#5be1ff"]} />
      {/* Synth / MIDI keyboard on desk */}
      <div className="absolute bottom-20 left-1/2 -translate-x-1/2">
        <div className="mx-auto h-8 w-64 rounded-md bg-[#1a1a2e] shadow-lg ring-1 ring-white/10">
          <div className="flex h-full items-end gap-px px-1 pb-1">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="flex-1 rounded-b-sm bg-white/85" style={{ height: "70%" }} />
            ))}
          </div>
        </div>
        {/* synth glow */}
        <div className="mx-auto mt-1 h-1 w-48 rounded-full bg-ui-pink/30 blur-sm" />
      </div>
      {/* "Now Playing" widget — shows what she's working on */}
      <div className="absolute left-6 bottom-32 rounded-lg bg-black/40 px-3 py-2 ring-1 ring-white/10 backdrop-blur-sm">
        <div className="text-[0.55rem] uppercase tracking-wide text-ui-teal/70">Now Producing</div>
        <div className="text-xs font-medium text-white/80">♡ Loneliness → Synth Line ♡</div>
        <div className="mt-1 flex items-center gap-1">
          <div className="h-1 w-1 animate-pulse rounded-full bg-ui-pink" />
          <div className="text-[0.5rem] text-white/40">demo · 3:42</div>
        </div>
      </div>
      {/* Floor shadow */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-black/60 to-transparent" />
      <Particles count={16} color="rgba(255,126,182,0.5)" />
    </div>
  );
}

// ── STUDIO ──
// Music production studio with monitors, acoustic panels, MIDI keyboard.
function Studio() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: "radial-gradient(120% 90% at 50% 20%, #16323a 0%, #0e2129 55%, #08141a 100%)" }}
    >
      <Glow className="left-1/4 top-10 h-72 w-72" color="rgba(63,217,208,0.22)" />
      <Glow className="right-10 bottom-10 h-72 w-72" color="rgba(91,225,255,0.16)" />
      {/* Dual monitors with DAW UI */}
      <div className="absolute right-12 top-16 flex gap-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-28 w-40 rounded border border-white/10 bg-gradient-to-b from-[#0d3b44] to-[#06222a] shadow-[0_0_30px_rgba(63,217,208,0.3)] overflow-hidden">
            {/* DAW waveform */}
            <div className="m-2 flex h-8 items-center gap-px">
              {Array.from({ length: 30 }).map((_, j) => (
                <div
                  key={j}
                  className="w-1 rounded-full bg-ui-teal/60"
                  style={{ height: `${30 + Math.abs(Math.sin(j * 0.5 + i)) * 60}%` }}
                />
              ))}
            </div>
            {/* Timeline */}
            <div className="mx-2 h-1 w-32 rounded bg-ui-teal/40" />
            <div className="mx-2 mt-1 h-1 w-20 rounded bg-ui-teal/30" />
          </div>
        ))}
      </div>
      {/* Acoustic panels */}
      <div
        className="absolute left-6 top-10 h-40 w-28 opacity-30"
        style={{ background: "repeating-conic-gradient(#0c2a31 0deg 90deg, #123c46 90deg 180deg) 0/22px 22px" }}
      />
      {/* MIDI keyboard */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
        <div className="h-12 w-80 rounded-md bg-[#0a0a14] shadow-lg ring-1 ring-white/10">
          <div className="flex h-full items-end gap-px px-1 pb-1">
            {Array.from({ length: 32 }).map((_, i) => (
              <div key={i} className="flex-1 rounded-b-sm bg-white/85" style={{ height: "75%" }} />
            ))}
          </div>
        </div>
      </div>
      {/* "REC" indicator */}
      <div className="absolute right-12 top-48 flex items-center gap-1.5 rounded bg-black/50 px-2 py-1">
        <div className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
        <span className="text-[0.6rem] font-bold uppercase text-red-400">REC</span>
      </div>
      <Particles count={14} color="rgba(63,217,208,0.5)" />
    </div>
  );
}

// ── GOTH ──
// Dark velvet mood with moon, candles, curtains.
function Goth() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: "radial-gradient(120% 90% at 50% 20%, #2a1840 0%, #160a24 55%, #0a0410 100%)" }}
    >
      <Glow className="left-1/2 top-6 h-56 w-56 -translate-x-1/2" color="rgba(160,107,255,0.22)" />
      {/* Moon with craters */}
      <div className="absolute right-12 top-10 h-24 w-24 rounded-full bg-[#cdbce8] shadow-[0_0_60px_rgba(160,107,255,0.6)]">
        <div className="absolute left-3 top-4 h-3 w-3 rounded-full bg-[#b8a5d8]/40" />
        <div className="absolute right-4 top-8 h-2 w-2 rounded-full bg-[#b8a5d8]/40" />
        <div className="absolute left-8 bottom-3 h-4 w-4 rounded-full bg-[#b8a5d8]/30" />
      </div>
      {/* Curtains */}
      <div className="absolute left-0 top-0 h-full w-24 bg-gradient-to-r from-black/80 to-transparent" />
      <div className="absolute right-0 top-0 h-full w-24 bg-gradient-to-l from-black/80 to-transparent" />
      {/* Candles with animated flames */}
      {[15, 35, 50, 65, 85].map((x, i) => (
        <div key={x} className="absolute bottom-12" style={{ left: `${x}%` }}>
          <motion.div
            className="mx-auto h-4 w-1.5 rounded-full bg-amber-300 blur-[1px]"
            animate={{ opacity: [0.6, 1, 0.7], scaleY: [1, 1.3, 1], scaleX: [1, 0.9, 1] }}
            transition={{ duration: 1.6 + i * 0.2, repeat: Infinity }}
            style={{ boxShadow: "0 0 12px rgba(255,180,80,0.6)" }}
          />
          <div className="h-12 w-2 bg-gradient-to-b from-[#e7e0ef] to-[#9a8db5]" />
          {/* candle base */}
          <div className="mx-auto h-1 w-4 rounded bg-[#3a2a4a]" />
        </div>
      ))}
      {/* Gothic arch window */}
      <div className="absolute left-1/2 top-1/4 h-40 w-32 -translate-x-1/2 -translate-y-1/2 opacity-20">
        <div className="mx-auto h-full w-full rounded-t-full border-2 border-[#a06bff]/30" />
      </div>
      <Particles count={10} color="rgba(160,107,255,0.45)" />
    </div>
  );
}

// ── COZY ──
// Warm fairy lights, city skyline, Rikumi's safe space.
function Cozy() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: "radial-gradient(120% 90% at 50% 25%, #4a2f2a 0%, #2c1c1f 55%, #160d12 100%)" }}
    >
      <Glow className="left-10 top-10 h-64 w-64" color="rgba(255,196,120,0.25)" />
      {/* Fairy lights along the top */}
      <div className="absolute left-0 right-0 top-6 flex justify-around">
        {Array.from({ length: 20 }).map((_, i) => (
          <motion.div
            key={i}
            className="h-2 w-2 rounded-full bg-amber-200"
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 2 + (i % 3), repeat: Infinity, delay: i * 0.1 }}
            style={{ marginTop: i % 2 ? 8 : 0, boxShadow: "0 0 8px rgba(255,210,140,0.8)" }}
          />
        ))}
      </div>
      {/* Hanging vine/string */}
      <div className="absolute left-0 right-0 top-10 h-px bg-amber-200/20" />
      {/* City skyline with lit windows */}
      <div className="absolute bottom-0 left-0 right-0 flex items-end gap-1 opacity-60">
        {Array.from({ length: 30 }).map((_, i) => (
          <div key={i} className="bg-[#1a2b40]" style={{ width: 18, height: 30 + ((i * 37) % 100) }}>
            {/* lit windows */}
            {Array.from({ length: 3 }).map((_, j) => (
              <div
                key={j}
                className="mx-auto mt-1 h-1 w-1"
                style={{
                  background: (i * 7 + j * 13) % 4 < 2 ? "rgba(255,210,140,0.8)" : "transparent",
                  boxShadow: (i * 7 + j * 13) % 4 < 2 ? "0 0 4px rgba(255,210,140,0.6)" : "none",
                }}
              />
            ))}
          </div>
        ))}
      </div>
      {/* "Tea" mug on desk */}
      <div className="absolute bottom-24 right-16">
        <div className="h-8 w-10 rounded-b-lg bg-[#6a4a3a] shadow-lg">
          <div className="mx-auto mt-1 h-1 w-7 rounded-full bg-[#3a2a1a]" />
        </div>
        {/* steam */}
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute -top-2 h-4 w-1 rounded-full bg-white/20"
            style={{ left: 4 + i * 4 }}
            animate={{ y: [-2, -10], opacity: [0.4, 0] }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.5 }}
          />
        ))}
      </div>
      <Particles count={12} color="rgba(255,210,140,0.5)" />
    </div>
  );
}

// ── NEON (cyberpunk) ──
function Neon() {
  return (
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, #1a0a2e 0%, #20043a 50%, #0a0118 100%)" }}>
      <Glow className="-left-10 top-1/4 h-72 w-72" color="rgba(255,0,170,0.3)" />
      <Glow className="right-0 top-10 h-72 w-72" color="rgba(0,200,255,0.28)" />
      {/* perspective grid floor */}
      <div
        className="absolute bottom-0 left-0 right-0 h-1/2 opacity-40"
        style={{
          backgroundImage:
            "linear-gradient(rgba(91,225,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,126,182,0.35) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          transform: "perspective(300px) rotateX(60deg)",
          transformOrigin: "bottom",
        }}
      />
      {/* Holo panels with "data" */}
      <div className="absolute right-10 top-16 h-32 w-44 rounded border border-ui-cyan/40 bg-ui-cyan/5 backdrop-blur-sm shadow-[0_0_30px_rgba(91,225,255,0.4)] overflow-hidden">
        <div className="border-b border-ui-cyan/20 px-2 py-1 text-[0.55rem] uppercase text-ui-cyan/70">System Status</div>
        <div className="space-y-1 p-2">
          {[["CPU", 67], ["GPU", 42], ["NET", 88]].map(([label, val]) => (
            <div key={label as string} className="flex items-center gap-2">
              <span className="w-6 text-[0.5rem] text-white/50">{label}</span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-ui-cyan" style={{ width: `${val}%` }} />
              </div>
              <span className="w-6 text-right text-[0.5rem] text-ui-cyan/70">{val}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute left-10 top-24 h-24 w-32 rounded border border-ui-pink/40 bg-ui-pink/5 shadow-[0_0_30px_rgba(255,126,182,0.4)]">
        <div className="border-b border-ui-pink/20 px-2 py-1 text-[0.55rem] uppercase text-ui-pink/70">Viewers</div>
        <div className="px-2 py-2 text-2xl font-bold text-ui-pink">∞</div>
      </div>
      <Particles count={20} color="rgba(91,225,255,0.6)" />
    </div>
  );
}

// ── CUSTOM ──
function Custom({ url, type }: { url: string | null; type: "image" | "video" | null }) {
  if (!url) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-ui-ink text-white/50">
        Load a custom background in Settings → Background
      </div>
    );
  }
  if (type === "video") {
    return <video className="absolute inset-0 h-full w-full object-cover" src={url} autoPlay loop muted playsInline />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="absolute inset-0 h-full w-full object-cover" src={url} alt="Custom background" />;
}
