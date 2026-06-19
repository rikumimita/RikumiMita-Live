# Skill: streamerbot_control_skill

**Description:** Read state from Streamer.bot and trigger whitelisted actions.
Use to coordinate alerts, run custom sub/donation flows, or pull info from
Streamer.bot's event log.
**When to use:** When chat asks for a Streamer.bot action, or when an event
should fire a Streamer.bot flow.
**Emotion:** any · **Animation:** any

## Available Streamer.bot actions

The exact set is determined by the backend's Streamer.bot whitelist (Settings →
Integrations → Streamer.bot). Query the API: `GET /api/streamerbot/actions`.

Common actions:
- `GetActions` — list all configured actions in Streamer.bot
- `DoAction` — fire a named action by ID or name
- `GetEvents` — list recent events Streamer.bot has seen

## Usage

```
[STREAMERBOT:action=DoAction,name=Celebrate Sub]
```

The backend parses this and sends it via the Streamer.bot WebSocket.

## Examples

- Mass gift sub → also emit `[STREAMERBOT:action=DoAction,name=Mass Gift Celebration]`
- Viewer asks for a sound effect → emit `[STREAMERBOT:action=DoAction,name=Play SFX, args=sfx_name]`

## Boundaries

- Never fire actions that spend money (donations, gift subs) without explicit user request.
- If unsure whether an action is allowed, query the whitelist first.

## Improvement history
- (auto-appended by the self-improving loop)
