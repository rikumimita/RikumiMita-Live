# RikumiMita-Live — AI eGirl VTuber (v3) 💖🐱🖤

A fully-featured, autonomous AI streamer app for **Rikumi Mita**. Built to drop
into an existing OBS scene with overlays off by default + transparent background,
so your existing stream setup stays untouched. Rikumi talks, lip-syncs, chats in
character, dances to MMD motion data, reacts to streaming events, **hosts her
own live stream autonomously** via the Hermes Agent, and can control OBS +
Streamer.bot via whitelisted actions.

> **Status: v3.1.0.** All features listed below are implemented + tested.
> See `PLANS.md` for future work not yet done.

---

## Quick start (Docker — recommended)

```bash
# 1. Copy env template
cp .env.example .env

# 2. Drop additional VRM outfits into assets/outfits/<name>/.vrm (optional)

# 3. Build and start all services
#    (ollama + ollama-init + hermes + kokoro + backend + frontend)
docker compose up --build

# 4. Open the frontend
open http://localhost:3000

# 5. Add to OBS as a Browser Source:
#    URL: http://localhost:3000
#    Width: 1920, Height: 1080
#    (Background is transparent by default — your OBS scene shows through.)
```

For GPU acceleration (much faster LLM + TTS):
```bash
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up --build
```

The first boot pulls the Hermes 3 model into Ollama (~5GB download — takes
several minutes depending on your connection). After that, Rikumi starts
chatting autonomously within 12 seconds. The model is cached in the
`ollama-models` volume so subsequent `docker compose up` is fast.

## Quick start (local dev)

```bash
# Frontend (terminal 1)
cd frontend && npm install && npm run dev
# → http://localhost:3000

# Backend (terminal 2)
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export HERMES_DATA_DIR=$(pwd)/../data/hermes
export ASSETS_DIR=$(pwd)/../assets
python -m rikumi_backend
# → ws://localhost:8765  +  http://localhost:8765/api/health
```

Without a backend, the frontend shows "● connecting…" and retries with
exponential backoff. With the backend running, it talks to Hermes for real
LLM responses, Kokoro for voice cloning, and the autonomous host loop.

---

## Completed Features

### Avatar + Animation
- **VRM avatar** rendered with three.js + @pixiv/three-vrm.
- **Delta-from-rest retarget** for Mixamo FBX clips — no more arm-twisting.
  The old constant 72° Euler offset baked into every upper-arm keyframe is
  gone; we subtract the source's frame-0 pose and apply the delta on top of
  the VRM's actual rest pose.
- **Per-axis Euler clamps** in bone-local space (anatomical limits per bone)
  so combined rotations don't compound into impossible poses.
- **MMD .vmd retarget** with correct handedness conversion (negate Z only),
  delta-from-rest for every bone, **2-bone leg IK** solved from MMD `足ＩＫ`
  target positions, and **センター hip motion** for crouch/jump.
- **Planted-feet constraint** in idle/gesture — right foot is the anchor
  (no motion), left does a tiny weight-shift sway. At least one foot is always
  on the floor in idle/gesture states. During dances both feet can leave the
  floor (the IK solver honors jumps/floats).
- **Natural idle pose** — arms down at her sides (70° Z-rotation from T-pose),
  hands pointing down with palms facing her body, elbows slightly bent.
  Subtle breath + sway modulation.
- **Idle motion loop** — random subtle idle motions every 8-25s:
  `look_around` (gentle single-direction head turn, ~8°), `head_tilt` (~6°),
  `shift_weight`, `breath`. No arm-raising, no forced blinks, no wild head
  shaking.
- **Live2D-style layered SVG fallback** — separate motion-g groups for back
  hair, body, head, eyes, eyebrows, mouth, front hair, ears. Each layer has
  its own spring animation; emotion drives eyebrow angle, eye-open, mouth
  curve, blush opacity, ear perk. Gaze + saccades + blinks. Heterochromia
  (blue left, green right). Used when WebGL/VRM is unavailable.

### Camera
- **3 streamer-style camera presets** with smooth tween transitions:
  - `full` — entire body, establishing shot (looks at mid-body so head + feet
    are both visible)
  - `upper` — mid-torso to head, talking-head cam
  - `corner` — avatar appears SMALL in the bottom-right corner (uses
    `camera.setViewOffset()` to crop the bottom-right quadrant of the full frame)
- **Free camera mode** — drag-orbit, wheel-zoom, right-drag-pan. Auto-cycling
  paused while in free mode.
- **Corner inset cam** — a second VRMAvatar instance in a 240×180 bottom-right
  facecam-style box. When enabled, the main avatar is hidden (the inset IS
  the avatar view). Centered horizontally on her head/shoulders.
- **Camera panel** (🎥) — visual angle picker, free-mode toggle with control
  hints, auto-cycle toggle, reset buttons.
- **Camera persistence** — changing the camera angle does NOT reset zoom/pan.
  Camera state persists across settings changes. Only the explicit "Reset
  zoom/pan" button or API call resets it.
- Keyboard shortcuts: `Alt+↑↓` zoom, `Ctrl+arrows` pan, `Esc` toggle all overlays.

### TTS
- **Kokoro** (default) — fastest open-source voice cloning, low latency.
  Runs in its own Docker container built from `kokoro/Dockerfile`. Clones the
  reference voice at `/assets/voices/RikumiMita-Short.wav` on first use.
- **edge-tts** — free, neural, no GPU. SSML-style prosody per emotion.
- **VibeVoice** — high-quality voice cloning (engine stub; requires separate
  VibeVoice server).
- **Qwen3** — Alibaba's Qwen3-Audio multilingual TTS with voice cloning
  (engine stub; requires separate Qwen3 server).
- **Silence** engine — offline fallback (debug).
- TTS engine is JSON-config-driven (Settings → TTS); switch at runtime without
  restart. Reference audio is hot-swappable via the API
  (`POST /api/config/tts.reference_audio`).

### Backend (FastAPI WebSocket + REST API)
- **WebSocket** at `ws://host:8765/ws` — bidirectional JSON channel.
- **REST API** (see `docs/API.md` for full reference):
  - `GET /api/health` — liveness probe
  - `GET/POST /api/config` — full JSON config + deep-merge partial update
  - `GET/POST /api/config/{path}` — get/set a specific config value at dotted path
  - `POST /api/chat` — submit a chat message in canonical format
  - `POST /api/tts` — direct TTS (no LLM call)
  - `POST /api/event` — fire a streaming event
  - `GET /api/skills` — list loaded Hermes skills
  - `GET /api/obs/actions` — list OBS actions with whitelist state
  - `GET /api/streamerbot/actions` — list Streamer.bot actions with whitelist
  - `POST /api/autonomous/{enabled}` — toggle autonomous host loop
  - `GET /api/outfits` — list available outfits
  - `POST /api/outfits/swap` — swap VRM outfit

### Chat Message Ingestion + Grouping
- **Canonical format**: `[HH:MM:SS] [Platform] [Username]: message`
- **Message grouping**: when multiple chat messages arrive within
  `chat_grouping.window_ms` (default 1200ms), they are grouped into a single
  TTS response that addresses the group as a whole. Configurable via the API.
  Set `window_ms=0` to disable grouping.
- All chat messages flow through Hermes Agent for the response.

### Hermes Agent
- **Hermes Agent** is the AI — the backend ALWAYS talks to Hermes Agent,
  never to the LLM provider directly. Hermes Agent runs the agent loop
  (skills + memory + LLM call) and uses Ollama as its LLM provider.
- **Skill matching** — keyword-matches incoming messages against 17 skill
  files (greeting, comfort, music_talk, joke, goth_mode, dance, realness,
  farewell, gratitude, boundary, smalltalk, motions_catalog, obs_control,
  streamerbot_control, stream_interaction, subscriber_thankyou,
  gift_sub_celebration).
- **Memory retrieval** — reads per-platform + per-user + global + session
  memory files from `/data/hermes/memories/`.
- **Multi-session continuity** — when the current session file exceeds 200
  lines, it's archived to `session_history.md`. The last 3 session summaries
  are included in the agent's context for cross-session memory.
- **System prompt assembly** — persona + active skills + retrieved memories +
  motions catalog + current stream config so Hermes knows what's available.
- **LLM call** to the configured backend (Hermes / OpenRouter / LM Studio /
  Ollama). All speak OpenAI-compatible `/v1/chat/completions`.
- **TTS trigger parser** — extracts `[TTS:emotion=,priority=,animation=]...[/TTS]`
  from the LLM response.
- **OBS / Streamer.bot trigger parser** — extracts `[OBS:action=...]` and
  `[STREAMERBOT:action=...]` triggers and executes them via the websocket
  clients (subject to whitelist).
- **OBS query parsing** — extracts `[OBS_QUERY:action=...]` triggers for
  read-only Get* actions. Query results are appended to the session memory
  so the agent sees them on its next interaction.
- **Self-improving loop** — appends to the per-user memory file + bumps skill
  usage counts on every interaction.

### Autonomous Host
- Backend owns the loop. Calls `HermesAgent.autonomous_tick()` every
  `min_interval_s`–`max_interval_s` (default 45–90s) of silence.
- **Hermes picks the topic** from the configured topic list (per spec).
- Pushes `autonomous_tick` message to all WS clients with the line + topic +
  audio + animation.
- Never talks over a currently-playing TTS line.
- Toggleable from Settings → Hermes → Autonomous Host.

### OBS WebSocket Integration
- **`obs_control_skill`** Hermes skill — agent can read scene info + take
  whitelisted actions via `[OBS:action=...]` triggers in its responses.
- **`[OBS_QUERY:action=...]` triggers** — read-only Get* queries whose
  results are appended to the session memory for context.
- **OBS WebSocket v5 client** with auto-reconnect.
- **Whitelist of 17 actions**: GetSceneList, SetCurrentScene, GetInputList,
  GetSceneItemList, SetSceneItemEnabled, GetSourceActive, StartOutput,
  StopOutput, GetOutputStatus, SetMute, GetVolume, SetVolume,
  ToggleInputMute, GetProfileList, SetCurrentProfile,
  GetSceneCollectionList, SetCurrentSceneCollection.
- **REST endpoint** `GET /api/obs/actions` returns all actions with each
  marked enabled/disabled based on the current whitelist.
- Whitelist is JSON-config-driven (Settings → Integrations → OBS).
- See `docs/OBS_SETUP.md` for the OBS setup guide.

### Streamer.bot WebSocket Integration
- **`streamerbot_control_skill`** Hermes skill — agent can fire actions via
  `[STREAMERBOT:action=...]` triggers.
- **Streamer.bot WebSocket client** with auto-reconnect.
- **Event subscription** — subscribes to Twitch/YouTube/General event
  broadcasts from Streamer.bot. Event listeners are called with incoming
  events so they can be processed as streaming events.
- **Whitelist of 7 actions**: GetActions, DoAction, GetEvents,
  SubscribeEvents, UnsubscribeEvents, GetSources, GetOutputs.
- **REST endpoint** `GET /api/streamerbot/actions` returns all actions with
  whitelist state.
- See `docs/STREAMERBOT_SETUP.md` for the Streamer.bot setup guide.

### Alerts (Per-event Motion Triggers)
- For each streaming event type (new_subscriber, raid, donation, etc.),
  configure a **list of motions** the avatar can randomly choose from.
- When an event arrives, the backend:
  1. Generates a Hermes reaction.
  2. Synthesizes TTS.
  3. Broadcasts the response to all WS clients.
  4. Updates overlays (shows alert popup if enabled).
  5. Triggers a random motion from the configured list for that event type.
- **Alerts panel** (🔔) — visual editor for the per-event motion lists. Pick
  from 17 motions. Changes pushed to the backend JSON config immediately.

### Backgrounds
- **Transparent** (default) — clean for OBS browser source compositing.
- **Bedroom** — night-sky window with stars + moon, "Now Producing" widget,
  synth/MIDI keyboard, anime figure shelf, neon sign.
- **Studio** — DAW waveforms on dual monitors, "REC" indicator, MIDI keyboard,
  acoustic panels.
- **Goth** — moon with craters, 5 animated candles with glowing flames,
  gothic arch window, curtains.
- **Cozy** — fairy lights, city skyline with lit windows, steaming tea mug.
- **Neon** — cyberpunk perspective grid, holo panels with system stats
  (CPU/GPU/NET bars) + viewer count.
- **Greenscreen** (configurable chroma), **custom** (image/video).

### Overlays
- **OFF by default** — designed to drop into an OBS scene that already has
  its own overlays.
- **Overlay themes**: off, cute, goth, cozy, neon (CSS variable theming via
  `data-overlay-theme` attribute on `<html>`).
- **Per-element visibility** in the dedicated 🎨 Overlays panel:
  - Top HUD (LIVE + clock + uptime)
  - Chat panel
  - Corner cam (facecam)
  - Voice indicator
  - Event popups (alerts)
  - Zachary Binx 🐱
  - Debug overlay
- The **main control bar** at the bottom is always visible by default.
- **Hide button** (👁 or Esc) hides the bottom bar AND all overlays for clean
  OBS output. Press Esc again to bring everything back. No "Press Esc" hint
  message is shown.
- **Overlay updates via WS** — when a streaming event arrives via the
  websocket, the backend pushes an `overlay_update` message that triggers an
  alert popup + a random motion from the configured list.

### Streamer-style UI
- **Main bar at the bottom** — brand + connection status, panel buttons
  (overlays, camera, alerts, dance, stream-deck, simulator, settings),
  quick toggles (background, hide overlays), camera angle quick-select +
  free-cam toggle, volume.
- **Topic bar** — small bottom-centered pill showing the current autonomous
  host topic, just above the main bar. Only shown when the host is active.
- **StreamHud** (optional) — LIVE indicator + clock + uptime (top of screen).
  The autonomous host toggle has been REMOVED from this HUD — it's now in
  Settings → Hermes.
- **Stream Deck** is always available (no enable/disable toggle).
- **No "mock" indicators** — the frontend either shows "● live" (connected
  to backend) or "● connecting" (auto-reconnecting with exponential backoff).
  No separate mock mode; the backend is the single source of truth.

### Built-in Chat
- Shows messages from the built-in chat input AND messages received via the
  REST API or WS `chat_incoming` messages.
- **Platform icons** for Twitch, YouTube, Kick, TikTok, Discord, custom.
- **Avatars**: deterministic pastel circle with the user's initial for
  incoming messages; Rikumi's thumbnail for her replies.
- Per-message timestamp + username + platform icon.

### JSON Config
- All config lives in `/data/hermes/config.json` (externally mounted in
  Docker). Editable via the REST API or directly as a file.
- Sections: tts, avatar, camera, overlays, background, autonomous, alerts,
  obs, streamerbot, llm, chat_grouping.
- The Hermes Agent reads this same file to know what motions / overlays /
  triggers are available.
- Config version is tracked; old config files are auto-migrated to new
  defaults on backend startup.

### Docker
- `docker compose up --build` starts 6 services:
  - `ollama` — public `ollama/ollama:latest` image running the Hermes 3 model
    weights (LLM provider).
  - `ollama-init` — one-shot container that runs `ollama pull hermes3` on
    first boot. Cached in the `ollama-models` volume.
  - `hermes` — **Hermes Agent** (built from `hermes/Dockerfile`). The AI.
    Loads skills + memory from `/data/hermes`, runs the agent loop, exposes
    an OpenAI-compatible API at `http://hermes:8000/v1/chat/completions`.
    Uses Ollama as its LLM provider.
  - `kokoro` — built from `kokoro/Dockerfile` (public `kokoro-onnx` package,
    no registry auth required).
  - `backend` — FastAPI WebSocket + REST API server. ALWAYS talks to Hermes
    Agent — never to Ollama directly.
  - `frontend` — Next.js 14 standalone build.
- **GPU support** — `docker compose -f docker-compose.yml -f docker-compose.gpu.yml up`
  switches ollama to the GPU image + adds NVIDIA device reservation.
- **External mounts**:
  - `./data` → `/data/hermes` (skills + memories + config.json — persists
    across rebuilds).
  - `./assets` → `/assets` (VRM models + voice samples + outfits — read-only).

#### Architecture

```
frontend ──WS──▶ backend ──HTTP──▶ hermes (Hermes Agent) ──HTTP──▶ ollama (LLM)
                                                                  │
                                                                  └─ runs hermes3 model
```

The backend's `LLMClient` always points at `http://hermes:8000/v1/chat/completions`.
Hermes Agent runs the agent loop (skills + memory + LLM call) and uses Ollama
as its LLM provider. The backend never bypasses Hermes to call Ollama directly.

### Assets Folder Structure
```
assets/
├── models/                     # Default VRM
│   └── RikumiMita-O5-H1-N1-S1.vrm
├── voices/                     # Reference audio for voice cloning
│   └── RikumiMita-Short.wav
└── outfits/                    # Additional outfits (subfolders)
    └── (drop .vrm files in subfolders here)
```

### Documentation
- `docs/API.md` — full REST API + WebSocket reference
- `docs/SKILLS.md` — skill authoring guide
- `docs/OBS_SETUP.md` — OBS browser source setup guide
- `docs/STREAMERBOT_SETUP.md` — Streamer.bot integration guide
- `PLANS.md` — future work not yet implemented

---

## Customizing Rikumi

### Config (JSON)
- All config is in `/data/hermes/config.json` — editable via the REST API or
  directly as a file. Changes are picked up immediately by the backend.
- Sections: tts, avatar, camera, overlays, background, autonomous, alerts,
  obs, streamerbot, llm, chat_grouping.

### Skills
- Edit any file in `/data/hermes/skills/` — add example prompts, change the
  description, append improvement notes.
- Add a new skill: drop a new `my_skill.md` file in `/data/hermes/skills/`
  and add an entry to `SKILLS_INDEX.md`. The backend picks it up on next chat.
- See `docs/SKILLS.md` for the skill authoring guide.

### Per-user memories
- Auto-created at `/data/hermes/memories/platforms/{platform}/users/{username}.md`
  on first interaction. Append-only — never edited by the user, only by Hermes.

### Streaming-event reactions
- Edit the relevant skill file: `subscriber_thankyou_skill.md`,
  `gift_sub_celebration_skill.md`, etc.
- Configure alert motion lists in the 🔔 Alerts panel (or via the API).

### Outfits
- Drop a `.vrm` file in `assets/outfits/<name>/`. It appears in the
  Settings → Avatar → Outfits picker + `GET /api/outfits`.

---

## Tech stack

- **Frontend:** Next.js 14 · TypeScript · Tailwind · Framer Motion · Zustand ·
  three.js · @pixiv/three-vrm · Web Speech API · Web Audio API
- **Backend:** FastAPI · uvicorn · httpx · edge-tts · websockets · pydantic
- **AI:** Hermes Agent (Nous Research's agent framework — runs the agent loop
  with skills + memory, exposes an OpenAI-compatible API at
  `http://hermes:8000/v1/chat/completions`). Hermes Agent uses **Ollama** as
  its LLM provider (Ollama runs the Hermes 3 model weights). The backend
  ALWAYS talks to Hermes Agent — it never calls Ollama directly.
- **Voice cloning:** Kokoro (via `kokoro/Dockerfile` — public `kokoro-onnx`
  package, no registry auth). VibeVoice + Qwen3 engine stubs also available.
- **Integrations:** OBS WebSocket v5 · Streamer.bot WebSocket
- **Containerization:** Docker · docker-compose · multi-stage builds ·
  external volume mounts for /data + /assets

---

## License & attribution

All technologies used are free / open-source. Rikumi Mita is an original
character. Hermes Agent is © Nous Research. Kokoro is © hexgrad. Ollama is
© Ollama. three-vrm is © Pixiv. OBS is © OBS Project. Streamer.bot is
© Streamer.bot.
