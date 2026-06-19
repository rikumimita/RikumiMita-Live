# API Reference — Rikumi Mita Backend

Base URL: `http://localhost:8765`

All endpoints accept + return JSON. WebSocket at `ws://localhost:8765/ws`.

---

## Health

### `GET /api/health`
Liveness probe.

**Response:**
```json
{
  "status": "ok",
  "version": "3.0.0",
  "obs_connected": false,
  "streamerbot_connected": false,
  "clients": 0,
  "autonomous_host": true
}
```

---

## Config (JSON)

All config is stored in `/data/hermes/config.json` and editable via these endpoints.

### `GET /api/config`
Returns the full JSON config.

### `POST /api/config`
Deep-merges a partial config update. Body: any subset of the config.

**Example:**
```bash
curl -X POST http://localhost:8765/api/config \
  -H "Content-Type: application/json" \
  -d '{"tts": {"engine": "edge"}}'
```

### `GET /api/config/{path}`
Get a specific config value at a dotted path.

**Example:** `GET /api/config/tts.engine` → `{"path": "tts.engine", "value": "kokoro"}`

### `POST /api/config/{path}`
Set a specific config value at a dotted path.

**Example:**
```bash
curl -X POST http://localhost:8765/api/config/tts.engine \
  -H "Content-Type: application/json" \
  -d '"edge"'
```

---

## Chat

### `POST /api/chat`
Submit a chat message in the canonical format. Returns immediately; the response is broadcast to all WebSocket clients.

**Body:**
```json
{ "message": "[14:23:01] [Twitch] [CoolCat42]: hey rikumi!" }
```

**Response:**
```json
{ "ok": true, "received": "[14:23:01] [twitch] [CoolCat42]: hey rikumi!" }
```

Messages arriving within `chat_grouping.window_ms` (default 1200ms) are grouped into a single TTS response.

---

## TTS

### `POST /api/tts`
Trigger TTS directly without going through Hermes.

**Body:**
```json
{
  "text": "Hello chat!",
  "emotion": "happy",
  "animation": "wave",
  "priority": "normal",
  "interrupt": false
}
```

---

## Streaming Events

### `POST /api/event`
Fire a streaming event (sub, raid, donation, ...). Generates a Hermes reaction + broadcasts to all WS clients + triggers a random motion from the configured alert list.

**Body:**
```json
{
  "event_type": "new_subscriber",
  "platform": "twitch",
  "username": "CoolCat42",
  "data": { "tier": 1, "streak_months": 3 }
}
```

**Event types:** `new_subscriber`, `resubscriber`, `gift_sub`, `mass_gift_sub`, `new_follower`, `raid`, `donation`, `hype_train_start`, `hype_train_level_up`, `channel_point_redemption`, `first_chatter`, `user_return`.

---

## Skills

### `GET /api/skills`
List all loaded Hermes skills.

**Response:**
```json
{
  "skills": [
    { "name": "greeting_skill", "description": "Warmly welcome a viewer..." }
  ],
  "total": 17
}
```

---

## OBS Integration

### `GET /api/obs/actions`
List all known OBS actions with whitelist state.

**Response:**
```json
{
  "actions": [
    { "action": "SetCurrentScene", "description": "Switch to a named scene", "category": "scene", "params": ["scene"], "enabled": true }
  ],
  "connected": true,
  "enabled": true
}
```

---

## Streamer.bot Integration

### `GET /api/streamerbot/actions`
List all known Streamer.bot actions with whitelist state.

---

## Autonomous Host

### `POST /api/autonomous/{enabled}`
Toggle the autonomous host loop.

**Example:** `POST /api/autonomous/false` → `{"autonomous_host": false}`

---

## Outfits

### `GET /api/outfits`
List available outfits (subfolders of `assets/outfits/` + the default model).

**Response:**
```json
{
  "outfits": [
    { "name": "RikumiMita-O5-H1-N1-S1", "vrm_path": "/assets/models/RikumiMita-O5-H1-N1-S1.vrm" }
  ],
  "current": "default"
}
```

### `POST /api/outfits/swap`
Swap to a named outfit. Broadcasts `outfit_swap` to all WS clients.

**Body:**
```json
{ "outfit": "casual" }
```

---

## WebSocket

### `ws://localhost:8765/ws`

Bidirectional JSON channel.

**Client → Server messages:**
- `chat` — submit a chat message
- `set_emotion` — change avatar emotion
- `set_camera` — change camera angle
- `set_free_camera` — toggle free camera
- `play_dance` / `stop_dance` — control MMD dances
- `autonomous_host` — toggle autonomous host
- `overlay_update` — update overlay config
- `streaming_event` — fire a streaming event
- `tts` — direct TTS
- `action` — play a one-shot action
- `queue_action` — skip / clear / pause / resume the TTS queue

**Server → Client messages:**
- `status` — initial handshake + config snapshot
- `config_update` — backend config changed
- `outfit_swap` — VRM outfit changed
- `chat_incoming` — a chat message arrived (display in chat panel)
- `chat_response` — Rikumi's reply to a chat message
- `tts_event` — TTS audio to play
- `streaming_event_response` — reaction to a streaming event
- `action_trigger` — play a one-shot motion (e.g. from alert list)
- `autonomous_tick` — autonomous host line
- `overlay_update` — overlay element changed (alert popup, etc.)
- `play_dance` / `stop_dance` — dance control
- `emotion_change` — emotion changed
- `memory_event` / `skill_event` — telemetry
- `action_complete` / `queue_status` — acknowledgements
