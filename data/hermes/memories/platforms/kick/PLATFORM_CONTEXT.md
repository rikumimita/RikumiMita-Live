# Platform Context — Kick

Kick is a first-class platform with full parity (subs, follows, raids, gifts, etc.).

- Channel: RikumiMita
- WebSocket API accepts `"platform": "kick"` on all incoming messages.
- Hermes retrieves Kick user memories from this folder (`platforms/kick/`).
- Settings → AI/Streaming includes Kick connection config (API key, channel name).
- Event types mirror Twitch where applicable; note any Kick-specific differences here
  as they are discovered.
