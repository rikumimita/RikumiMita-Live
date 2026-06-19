"use client";

import { useEffect, useRef, useState } from "react";
import { useStore, type DebugPanelId } from "@/lib/store/useStore";
import { EMOTION_VOICE } from "@/lib/tts";

const PANELS: { id: DebugPanelId; label: string }[] = [
  { id: "hermes", label: "Hermes" },
  { id: "memory", label: "Memory" },
  { id: "skills", label: "Skills" },
  { id: "emotion", label: "Emotion" },
  { id: "tts", label: "TTS" },
  { id: "queue", label: "Queue" },
  { id: "websocket", label: "WebSocket" },
  { id: "performance", label: "Perf" },
];

function useFps() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let last = performance.now();
    const loop = () => {
      frames++;
      const now = performance.now();
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return fps;
}

const Panel = ({ id, title, children }: { id: DebugPanelId; title: string; children: React.ReactNode }) => {
  const togglePanel = useStore((s) => s.togglePanel);
  return (
    <div className="rounded-xl border border-white/10 bg-black/55 backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1">
        <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-ui-cyan">{title}</span>
        <button onClick={() => togglePanel(id)} className="text-white/40 hover:text-white" aria-label="Hide panel">
          ✕
        </button>
      </div>
      <div className="px-2.5 py-2 text-[0.72rem] leading-relaxed text-white/80">{children}</div>
    </div>
  );
};

const KV = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-2">
    <span className="text-white/45">{k}</span>
    <span className="text-right font-mono text-white/90">{v}</span>
  </div>
);

export default function DebugOverlay() {
  const panels = useStore((s) => s.debugPanels);
  const togglePanel = useStore((s) => s.togglePanel);
  const t = useStore((s) => s.telemetry);
  const emotion = useStore((s) => s.emotion);
  const intensity = useStore((s) => s.emotionIntensity);
  const speaking = useStore((s) => s.speaking);
  const queue = useStore((s) => s.queue);
  const current = useStore((s) => s.currentlyPlaying);
  const connected = useStore((s) => s.connected);
  const fps = useFps();
  const voice = EMOTION_VOICE[emotion];

  const wsCounts = useRef({ in: 0, out: 0 });
  wsCounts.current = {
    in: t.ws.filter((w) => w.dir === "in").length,
    out: t.ws.filter((w) => w.dir === "out").length,
  };
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;

  return (
    <div className="pointer-events-auto flex max-h-[78vh] w-[268px] flex-col gap-2 overflow-y-auto thin-scroll">
      {/* panel toggles */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/55 p-2 backdrop-blur-md">
        {PANELS.map((p) => (
          <button
            key={p.id}
            onClick={() => togglePanel(p.id)}
            className={`rounded px-1.5 py-0.5 text-[0.62rem] ${
              panels[p.id] ? "bg-ui-cyan/25 text-ui-cyan" : "bg-white/5 text-white/40"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {panels.hermes && (
        <Panel id="hermes" title="Hermes Agent">
          <KV k="backend" v={t.hermes.backend} />
          <KV k="model" v={t.hermes.model} />
          <KV k="latency" v={`${t.hermes.latencyMs} ms`} />
          <KV k="tokens" v={t.hermes.tokens} />
          <KV k="memory sys" v={t.hermes.memorySystem} />
          <KV k="learning loop" v={t.hermes.learningLoop ? "on" : "off"} />
          <KV k="totals" v={`${t.totals.memories} mem · ${t.totals.skills} skills`} />
        </Panel>
      )}

      {panels.memory && (
        <Panel id="memory" title="Memory (last 5)">
          {t.memories.length === 0 && <div className="text-white/40">no retrievals yet</div>}
          {t.memories.slice().reverse().map((m, i) => (
            <div key={i} className="mb-1 border-b border-white/5 pb-1">
              <div className="flex justify-between">
                <span className="text-ui-pink">{m.event}</span>
                <span className="font-mono text-white/60">{(m.relevance ?? 0).toFixed(2)}</span>
              </div>
              <div className="text-white/80">{m.summary}</div>
              <div className="truncate font-mono text-[0.62rem] text-white/35">{m.filePath}</div>
            </div>
          ))}
        </Panel>
      )}

      {panels.skills && (
        <Panel id="skills" title="Skills">
          {t.skills.length === 0 && <div className="text-white/40">no skills used yet</div>}
          {t.skills.slice().reverse().map((s, i) => (
            <div key={i} className="mb-1">
              <span className="text-ui-teal">{s.event}</span> · <span className="font-mono">{s.skillName}</span>
              <div className="text-white/55">{s.description}</div>
            </div>
          ))}
        </Panel>
      )}

      {panels.emotion && (
        <Panel id="emotion" title="Emotion">
          <KV k="current" v={emotion} />
          <KV k="intensity" v={intensity.toFixed(2)} />
          <KV k="pitch" v={voice.pitch.toFixed(2)} />
          <KV k="rate" v={voice.rate.toFixed(2)} />
          <KV k="volume×" v={voice.volume.toFixed(2)} />
          <div className="mt-1 text-white/45">reasoning: emotion set from last [TTS] trigger / event mapping</div>
        </Panel>
      )}

      {panels.tts && (
        <Panel id="tts" title="TTS">
          <KV k="engine" v={t.tts.engine} />
          <KV k="status" v={t.tts.status} />
          <KV k="inference" v={`${t.tts.inferenceMs} ms`} />
          <KV k="reference" v={t.tts.referenceFile} />
          <div className="mt-1.5 flex h-6 items-end gap-0.5">
            {Array.from({ length: 22 }).map((_, i) => (
              <span
                key={i}
                className="flex-1 rounded-sm bg-ui-teal/70"
                style={{ height: speaking ? `${20 + Math.abs(Math.sin(i + Date.now() / 120)) * 80}%` : "10%" }}
              />
            ))}
          </div>
        </Panel>
      )}

      {panels.queue && (
        <Panel id="queue" title="Event Queue">
          <KV k="playing" v={current ? current.eventType ?? current.kind : "—"} />
          <KV k="pending" v={queue.length} />
          {queue.map((q, i) => (
            <div key={q.id} className="flex justify-between text-white/70">
              <span>
                {i + 1}. {q.eventType ?? q.kind}
              </span>
              <span className="font-mono text-white/40">{q.priority}</span>
            </div>
          ))}
        </Panel>
      )}

      {panels.websocket && (
        <Panel id="websocket" title="WebSocket">
          <KV k="mode" v={connected ? "live" : "connecting"} />
          <KV k="connected" v={connected ? "yes" : "no"} />
          <KV k="msgs in/out" v={`${wsCounts.current.in}/${wsCounts.current.out}`} />
          <div className="mt-1 max-h-20 overflow-y-auto thin-scroll font-mono text-[0.62rem] text-white/55">
            {t.ws.slice().reverse().slice(0, 8).map((w, i) => (
              <div key={i}>
                {w.dir === "in" ? "←" : "→"} {w.type}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {panels.performance && (
        <Panel id="performance" title="Performance">
          <KV k="fps" v={fps} />
          <KV k="heap" v={mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : "n/a"} />
          <KV k="speaking" v={speaking ? "yes" : "no"} />
        </Panel>
      )}
    </div>
  );
}
