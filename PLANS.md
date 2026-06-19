# Rikumi Mita — Implementation Plan (TODO)

> Living document of work that has NOT been implemented yet.
> Completed features are documented in `README.md`.
> Last updated: v3.2.0

---

## Chat Integration Approach

Chat integration is handled externally — an external service connects to
whatever platforms you use (Twitch, YouTube, Kick, TikTok, Discord, etc.)
and forwards messages to Rikumi's REST API:

```
POST /api/chat
{ "message": "[14:23:01] [Twitch] [CoolCat42]: hey rikumi!" }
```

The `[Platform]` prefix in the canonical format tells Rikumi which platform
the message came from so she can display the correct platform icon in the
built-in chat panel. No direct platform integrations are planned — the API
is the single entry point for all chat messages.

---

## 🚧 TODO / Future Work

### Avatar
- [ ] Add finger-pose presets for emotions (e.g. peace sign for `playful`).
- [ ] Cloth physics for the front hair layer in the SVG fallback (currently
      just a rotation spring).
- [ ] True Live2D model support (.model3.json) as an alternative to VRM when
      the user has a Live2D asset.

### TTS
- [ ] Stream TTS audio chunks via WebSocket for lower latency (currently we
      wait for the full audio file before broadcasting).
- [ ] Per-emotion Kokoro voice variations (currently one cloned voice).
- [ ] VibeVoice + Qwen3 server Docker images (engine stubs exist; the actual
      TTS servers need to be running separately).

### Backend
- [ ] **Memory indexing** — current memory retrieval is O(file count). Add a
      simple keyword index for faster retrieval as the memory grows.
- [ ] **Self-improving loop execution** — currently we only append usage
      markers to skill files. Implement the actual improvement generation
      (Hermes evaluates its last response + suggests a skill edit) that runs
      on a schedule.

### Frontend
- [ ] **Outfit picker UI** — currently a basic list. Add a thumbnail preview
      per outfit.
- [ ] **Drag-to-reposition main bar** — currently fixed at bottom-center.
- [ ] **Custom overlay themes** — let users define their own overlay theme
      (colors, particles, layout) as a JSON file in `/data/hermes/overlays/`.
- [ ] **Alert popup styling per theme** — currently the popup is one style.
      Style it per overlay theme (goth = purple/candles, cute = pink hearts).
- [ ] **Mobile / touch input** for free camera (currently mouse-only).
- [ ] **Picture-in-picture for corner cam** — let the user drag the corner
      cam to any corner + resize it.

### Docker / Ops
- [ ] **NDI / Spout output** for clean composited video feed (currently OBS
      browser source is the only output method).
- [ ] **Prometheus metrics** endpoint for monitoring.
- [ ] **Per-container log aggregation** (currently each container logs to
      stdout).

### Hermes Agent
- [ ] **Per-user memory pruning** — currently memories grow forever. Add a
      configurable retention policy (e.g. keep last 100 interactions per
      user, archive older to `history.md`).
- [ ] **Skill auto-creation** — when Hermes encounters a situation no skill
      matches, it should propose a new skill file. Currently only manual.
- [ ] **Skill improvement loop** — actually generate improvement notes for
      skills that have been used N times (currently just appends a usage
      marker).
- [ ] **Tool use** — let Hermes call REST endpoints directly as tools (e.g.
      `get_outfits()`, `set_camera()`) instead of via text triggers.
