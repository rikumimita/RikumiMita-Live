"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";
import { runtime } from "@/lib/runtime/runtime";
import { BACKGROUND_THEMES, EMOTIONS, type Emotion } from "@/lib/types";
import PanelShell from "./PanelShell";

type Tab = "hermes" | "tts" | "avatar" | "scene" | "integrations" | "about";

/**
 * Settings panel — popup with tabbed sections. The autonomous host toggle
 * lives here (in the Hermes tab), as does the TTS engine picker, avatar
 * settings, scene/background, OBS / Streamer.bot integrations, etc.
 *
 * All changes are pushed to the backend's JSON config via the REST API and
 * reflected on the frontend optimistically.
 */
export default function SettingsPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("hermes");

  return (
    <PanelShell title="⚙ Settings" onClose={onClose} className="w-[420px]">
      {/* Tabs */}
      <div className="mb-3 flex flex-wrap gap-1 border-b border-white/10 pb-2">
        {(["hermes", "tts", "avatar", "scene", "integrations", "about"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-2.5 py-1 text-xs capitalize transition ${
              tab === t ? "bg-ui-pink/25 text-ui-pink ring-1 ring-ui-pink/40" : "text-white/65 hover:bg-white/10"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "hermes" && <HermesTab />}
      {tab === "tts" && <TtsTab />}
      {tab === "avatar" && <AvatarTab />}
      {tab === "scene" && <SceneTab />}
      {tab === "integrations" && <IntegrationsTab />}
      {tab === "about" && <AboutTab />}
    </PanelShell>
  );
}

// ─── Hermes tab ────────────────────────────────────────────────────────────

function HermesTab() {
  const autonomousHost = useStore((s) => s.autonomousHost);
  const cfg = useStore((s) => s.backendConfig);
  const llm = (cfg.llm ?? {}) as Record<string, unknown>;
  const auto = (cfg.autonomous ?? {}) as Record<string, unknown>;
  const topics = (auto.topics as string[]) ?? [];

  const setLLM = (key: string, val: unknown) => {
    fetch(`/api/config/llm.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ llm: { [key]: val } });
  };

  const setAuto = (key: string, val: unknown) => {
    fetch(`/api/config/autonomous.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ autonomous: { [key]: val } });
  };

  return (
    <div className="space-y-3">
      <Section title="Autonomous Host">
        <Toggle
          label="Enabled"
          on={autonomousHost}
          onClick={() => runtime.setAutonomousHost(!autonomousHost)}
        />
        <Row label="Min interval (s)">
          <input type="number" value={(auto.min_interval_s as number) ?? 45} onChange={(e) => setAuto("min_interval_s", Number(e.target.value))} className="input" />
        </Row>
        <Row label="Max interval (s)">
          <input type="number" value={(auto.max_interval_s as number) ?? 90} onChange={(e) => setAuto("max_interval_s", Number(e.target.value))} className="input" />
        </Row>
        <div className="text-[0.65rem] text-white/45">
          Hermes picks the topic for each tick from the list below. She speaks
          on her own when chat is quiet.
        </div>
        <div>
          <div className="mb-1 text-[0.7rem] text-white/55">Topics (comma-separated)</div>
          <textarea
            className="input min-h-[60px]"
            defaultValue={topics.join(", ")}
            onBlur={(e) => setAuto("topics", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
          />
        </div>
      </Section>

      <Section title="LLM Backend">
        <Row label="Backend">
          <select
            value={(llm.backend as string) ?? "hermes"}
            onChange={(e) => setLLM("backend", e.target.value)}
            className="input"
          >
            <option value="hermes">Hermes Agent</option>
            <option value="openrouter">OpenRouter</option>
            <option value="lmstudio">LM Studio</option>
            <option value="ollama">Ollama</option>
          </select>
        </Row>
        {llm.backend === "hermes" && (
          <>
            <Row label="Hermes URL">
              <input value={(llm.hermes_url as string) ?? ""} onChange={(e) => setLLM("hermes_url", e.target.value)} className="input" />
            </Row>
            <Row label="Model">
              <input value={(llm.hermes_model as string) ?? ""} onChange={(e) => setLLM("hermes_model", e.target.value)} className="input" />
            </Row>
          </>
        )}
        {llm.backend === "openrouter" && (
          <>
            <Row label="API key">
              <input type="password" value={(llm.openrouter_api_key as string) ?? ""} onChange={(e) => setLLM("openrouter_api_key", e.target.value)} className="input" />
            </Row>
            <Row label="Model">
              <input value={(llm.openrouter_model as string) ?? ""} onChange={(e) => setLLM("openrouter_model", e.target.value)} className="input" />
            </Row>
          </>
        )}
        <Row label="Max tokens">
          <input type="number" value={(llm.max_tokens as number) ?? 400} onChange={(e) => setLLM("max_tokens", Number(e.target.value))} className="input" />
        </Row>
        <Row label="Temperature">
          <input type="number" step="0.05" min="0" max="2" value={(llm.temperature as number) ?? 0.85} onChange={(e) => setLLM("temperature", Number(e.target.value))} className="input" />
        </Row>
      </Section>

      <Section title="Chat Grouping">
        <Row label="Window (ms)">
          <input type="number" value={(cfg.chat_grouping?.window_ms as number) ?? 1200} onChange={(e) => {
            fetch("/api/config/chat_grouping.window_ms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Number(e.target.value)) }).catch(()=>{});
            useStore.getState().applyBackendConfig({ chat_grouping: { window_ms: Number(e.target.value) } });
          }} className="input" />
        </Row>
        <div className="text-[0.65rem] text-white/45">
          Messages arriving within this window are grouped into a single response. 0 = no grouping.
        </div>
      </Section>
    </div>
  );
}

// ─── TTS tab ───────────────────────────────────────────────────────────────

function TtsTab() {
  const cfg = useStore((s) => s.backendConfig);
  const tts = (cfg.tts ?? {}) as Record<string, unknown>;

  const set = (key: string, val: unknown) => {
    fetch(`/api/config/tts.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ tts: { [key]: val } });
  };

  return (
    <div className="space-y-3">
      <Section title="TTS Engine">
        <Row label="Engine">
          <select value={(tts.engine as string) ?? "edge"} onChange={(e) => set("engine", e.target.value)} className="input">
            <option value="dot-tts">Dot-TTS (voice cloning — uses reference audio)</option>
            <option value="kokoro">Kokoro (preset voices, low latency)</option>
            <option value="edge">edge-tts (free, neural, no GPU)</option>
            <option value="silence">Silence (no audio — debug)</option>
          </select>
        </Row>
        {tts.engine === "edge" && (
          <Row label="Edge voice">
            <input value={(tts.edge_voice as string) ?? "en-US-AnaNeural"} onChange={(e) => set("edge_voice", e.target.value)} className="input" />
          </Row>
        )}
        {tts.engine === "dot-tts" && (
          <>
            <Row label="Dot-TTS URL">
              <input value={(tts.dot_tts_url as string) ?? "http://localhost:8810"} onChange={(e) => set("dot_tts_url", e.target.value)} className="input" />
            </Row>
            <Row label="Reference audio">
              <input value={(tts.reference_audio as string) ?? ""} onChange={(e) => set("reference_audio", e.target.value)} className="input" />
            </Row>
            <div className="text-[0.65rem] text-white/45">
              Dot-TTS clones Rikumi's voice from the reference audio using the dots.tts-soar model.
              Requires GPU. The reference is uploaded once on first use, then all TTS uses her cloned voice.
            </div>
          </>
        )}
        {tts.engine === "kokoro" && (
          <>
            <Row label="Kokoro URL">
              <input value={(tts.kokoro_url as string) ?? ""} onChange={(e) => set("kokoro_url", e.target.value)} className="input" />
            </Row>
            <Row label="Voice">
              <input value={(tts.kokoro_voice as string) ?? ""} onChange={(e) => set("kokoro_voice", e.target.value)} className="input" />
            </Row>
            <Row label="Reference audio">
              <input value={(tts.reference_audio as string) ?? ""} onChange={(e) => set("reference_audio", e.target.value)} className="input" />
            </Row>
            <div className="text-[0.65rem] text-white/45">
              Kokoro uses preset voices (af_heart = warm female). Does not clone from reference audio.
            </div>
          </>
        )}
      </Section>

      <Section title="Voice Volume">
        <Row label="Volume">
          <input type="range" min={0} max={1} step={0.05} value={(tts.volume as number) ?? 1} onChange={(e) => set("volume", Number(e.target.value))} className="w-40 accent-ui-pink" />
        </Row>
        <Toggle label="Muted" on={(tts.muted as boolean) ?? false} onClick={() => set("muted", !(tts.muted as boolean))} />
      </Section>

      <Section title="Music Volume">
        <MusicVolumeSection />
      </Section>

      <Section title="Test">
        <button
          onClick={() => runtime.directTts("Hi, I'm Rikumi. This is what my voice sounds like~ 💖", "happy", "wave")}
          className="w-full rounded-lg bg-ui-teal/20 px-3 py-1.5 text-sm text-ui-teal ring-1 ring-ui-teal/40 hover:bg-ui-teal/30"
        >
          🔊 Test voice
        </button>
      </Section>
    </div>
  );
}

// ─── Avatar tab ────────────────────────────────────────────────────────────

function AvatarTab() {
  const cfg = useStore((s) => s.backendConfig);
  const avatar = (cfg.avatar ?? {}) as Record<string, unknown>;
  const animationSpeed = useStore((s) => s.settings.animationSpeed);
  const updateSettings = useStore((s) => s.updateSettings);

  const set = (key: string, val: unknown) => {
    fetch(`/api/config/avatar.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ avatar: { [key]: val } });
  };

  return (
    <div className="space-y-3">
      <Section title="Avatar">
        <Row label="Animation speed">
          <input type="range" min={0.5} max={2} step={0.1} value={animationSpeed} onChange={(e) => updateSettings({ animationSpeed: Number(e.target.value) })} className="w-40 accent-ui-pink" />
        </Row>
        <Toggle label="Idle behavior" on={(avatar.idle_behavior_enabled as boolean) ?? true} onClick={() => set("idle_behavior_enabled", !(avatar.idle_behavior_enabled as boolean))} />
        <Row label="Idle min (s)">
          <input type="number" value={(avatar.idle_interval_min_s as number) ?? 8} onChange={(e) => set("idle_interval_min_s", Number(e.target.value))} className="input" />
        </Row>
        <Row label="Idle max (s)">
          <input type="number" value={(avatar.idle_interval_max_s as number) ?? 25} onChange={(e) => set("idle_interval_max_s", Number(e.target.value))} className="input" />
        </Row>
        <Row label="Idle dance chance">
          <input type="number" step="0.01" min="0" max="1" value={(avatar.idle_dance_chance as number) ?? 0.05} onChange={(e) => set("idle_dance_chance", Number(e.target.value))} className="input" />
        </Row>
      </Section>

      <Section title="Emotions (quick test)">
        <div className="flex flex-wrap gap-1">
          {EMOTIONS.map((em: Emotion) => (
            <button
              key={em}
              onClick={() => runtime.setEmotion(em)}
              className="rounded-full bg-white/5 px-2 py-0.5 text-[0.65rem] text-white/75 ring-1 ring-white/10 hover:bg-ui-pink/20"
            >
              {em}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Dances & Motions">
        <DancesMotionsSection />
      </Section>

      <Section title="Outfits">
        <OutfitPicker />
      </Section>
    </div>
  );
}

function OutfitPicker() {
  const [outfits, setOutfits] = useState<{name: string; vrm_path: string}[]>([]);
  const current = useStore((s) => s.backendConfig.avatar?.current_outfit as string) ?? "default";

  // Load outfit list from the backend
  useState(() => {
    fetch("/api/outfits").then((r) => r.json()).then((d) => setOutfits(d.outfits ?? [])).catch(() => {});
  });

  const swap = (name: string) => {
    fetch("/api/outfits/swap", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outfit: name }),
    }).catch(() => {});
  };

  return (
    <div className="space-y-1">
      <div className="text-[0.65rem] text-white/55">
        Outfits are subfolders of /assets/outfits/ — drop a new .vrm in a subfolder and it appears here.
      </div>
      <div className="flex flex-wrap gap-1.5">
        {outfits.length === 0 && (
          <div className="text-xs text-white/45">No outfits found.</div>
        )}
        {outfits.map((o) => (
          <button
            key={o.name}
            onClick={() => swap(o.name)}
            className={`rounded-lg px-2 py-1 text-xs ring-1 ${
              current === o.name ? "bg-ui-teal/25 text-ui-teal ring-ui-teal/50" : "bg-white/5 text-white/75 ring-white/10 hover:bg-white/10"
            }`}
          >
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Scene tab ─────────────────────────────────────────────────────────────

function SceneTab() {
  const background = useStore((s) => s.background);
  const chroma = useStore((s) => s.chromaColor);
  const setChroma = useStore((s) => s.setChroma);

  const pick = (theme: string) => {
    fetch("/api/config/background.theme", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(theme),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ background: { theme } });
    useStore.getState().setBackground(theme as never);
  };

  return (
    <div className="space-y-3">
      <Section title="Background">
        <div className="flex flex-wrap gap-1.5">
          {BACKGROUND_THEMES.map((th) => (
            <button
              key={th}
              onClick={() => pick(th)}
              className={`rounded-lg px-2 py-1 text-xs capitalize ring-1 ${
                background === th ? "bg-ui-pink/25 text-ui-pink ring-ui-pink/50" : "bg-white/5 text-white/75 ring-white/10 hover:bg-white/10"
              }`}
            >
              {th}
            </button>
          ))}
        </div>
        <div className="text-[0.65rem] text-white/45">
          'transparent' = clean for OBS browser source. 'greenscreen' = solid chroma color.
        </div>
      </Section>

      {background === "greenscreen" && (
        <Section title="Chroma color">
          <input type="color" value={chroma} onChange={(e) => setChroma(e.target.value)} className="h-10 w-full rounded-lg bg-transparent" />
        </Section>
      )}
    </div>
  );
}

// ─── Integrations tab ──────────────────────────────────────────────────────

function IntegrationsTab() {
  const cfg = useStore((s) => s.backendConfig);
  const obs = (cfg.obs ?? {}) as Record<string, unknown>;
  const sb = (cfg.streamerbot ?? {}) as Record<string, unknown>;

  const setObs = (key: string, val: unknown) => {
    fetch(`/api/config/obs.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ obs: { [key]: val } });
  };
  const setSb = (key: string, val: unknown) => {
    fetch(`/api/config/streamerbot.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ streamerbot: { [key]: val } });
  };

  return (
    <div className="space-y-3">
      <Section title="OBS WebSocket">
        <Toggle label="Enabled" on={(obs.enabled as boolean) ?? false} onClick={() => setObs("enabled", !(obs.enabled as boolean))} />
        <Row label="URL">
          <input value={(obs.ws_url as string) ?? ""} onChange={(e) => setObs("ws_url", e.target.value)} className="input" />
        </Row>
        <Row label="Password">
          <input type="password" value={(obs.password as string) ?? ""} onChange={(e) => setObs("password", e.target.value)} className="input" />
        </Row>
        <div className="text-[0.65rem] text-white/55">
          Whitelisted actions: {((obs.whitelist as string[]) ?? []).join(", ") || "(none)"}
        </div>
        <div className="text-[0.65rem] text-white/45">
          Query <code className="rounded bg-black/30 px-1">GET /api/obs/actions</code> for the full list with whitelist state.
        </div>
      </Section>

      <Section title="Streamer.bot WebSocket">
        <Toggle label="Enabled" on={(sb.enabled as boolean) ?? false} onClick={() => setSb("enabled", !(sb.enabled as boolean))} />
        <Row label="URL">
          <input value={(sb.ws_url as string) ?? ""} onChange={(e) => setSb("ws_url", e.target.value)} className="input" />
        </Row>
        <div className="text-[0.65rem] text-white/55">
          Whitelisted actions: {((sb.whitelist as string[]) ?? []).join(", ") || "(none)"}
        </div>
        <div className="text-[0.65rem] text-white/45">
          Query <code className="rounded bg-black/30 px-1">GET /api/streamerbot/actions</code> for the full list.
        </div>
      </Section>
    </div>
  );
}

// ─── About tab ─────────────────────────────────────────────────────────────

function AboutTab() {
  return (
    <div className="space-y-2 text-xs text-white/65">
      <div className="flex items-center gap-3">
        <motion.div
          animate={{ scaleX: [1, 1.4, 1], rotate: [0, -8, 0] }}
          transition={{ duration: 2.4, repeat: Infinity }}
          className="text-3xl"
        >
          🐱
        </motion.div>
        <div>
          <div className="font-semibold text-white">Rikumi Mita</div>
          <div>Digital eGirl influencer & music producer.</div>
          <div className="mt-1 text-white/40">v3.0.0 — autonomous AI streamer</div>
        </div>
      </div>
      <div className="border-t border-white/10 pt-2">
        Hermes Agent + skills + memory. Kokoro-FastAPI voice cloning.
        OBS + Streamer.bot integration. Full JSON config editable via REST API.
        See <code className="rounded bg-black/30 px-1">PLANS.md</code> for the
        full feature list.
      </div>
    </div>
  );
}

// ─── Shared UI bits ────────────────────────────────────────────────────────

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-b border-white/10 py-3 last:border-0">
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ui-pink">{title}</h3>
    <div className="space-y-2 text-sm">{children}</div>
  </section>
);

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex items-center justify-between gap-3">
    <span className="w-32 shrink-0 text-white/65">{label}</span>
    <span className="flex-1">{children}</span>
  </label>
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

/** Music volume section — controls dance music + future music player volume.
 * Separate from TTS volume. */
function MusicVolumeSection() {
  const music = (useStore((s) => s.backendConfig.music) ?? {}) as Record<string, unknown>;
  const setMusic = (key: string, val: unknown) => {
    fetch(`/api/config/music.${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(val),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ music: { [key]: val } });
  };
  return (
    <>
      <Row label="Volume">
        <input type="range" min={0} max={1} step={0.05} value={(music.volume as number) ?? 0.7} onChange={(e) => setMusic("volume", Number(e.target.value))} className="w-40 accent-ui-teal" />
      </Row>
      <Toggle label="Muted" on={(music.muted as boolean) ?? false} onClick={() => setMusic("muted", !(music.muted as boolean))} />
      <div className="text-[0.65rem] text-white/45">
        Controls music volume during dances + any future music player. Separate from voice volume.
      </div>
    </>
  );
}

/** Dances & Motions enable/disable section. */
function DancesMotionsSection() {
  const dancesEnabled = ((useStore((s) => s.backendConfig.dances) as Record<string, unknown> | undefined)?.enabled ?? true) as boolean;
  const motionsEnabled = ((useStore((s) => s.backendConfig.motions) as Record<string, unknown> | undefined)?.enabled ?? true) as boolean;

  const toggleDances = () => {
    const val = !dancesEnabled;
    fetch(`/api/dances/${val}`, { method: "POST" }).catch(() => {});
    useStore.getState().applyBackendConfig({ dances: { enabled: val } });
  };
  const toggleMotions = () => {
    const val = !motionsEnabled;
    fetch(`/api/motions/${val}`, { method: "POST" }).catch(() => {});
    useStore.getState().applyBackendConfig({ motions: { enabled: val } });
  };

  return (
    <>
      <Toggle label="Dances enabled" on={dancesEnabled} onClick={toggleDances} />
      <Toggle label="Motions enabled" on={motionsEnabled} onClick={toggleMotions} />
      <div className="text-[0.65rem] text-white/45">
        Disable to hide all dances/motions from the UI + API. The 💃 button stays
        visible but shows an empty list.
      </div>
    </>
  );
}
