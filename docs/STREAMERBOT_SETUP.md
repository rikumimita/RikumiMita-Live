# Streamer.bot Setup Guide

Rikumi Mita can interact with Streamer.bot via its WebSocket API. This lets her fire Streamer.bot actions (sound effects, scene switches, custom flows) based on what's happening in chat.

## Prerequisites

- Streamer.bot installed + running
- The Rikumi Mita stack running (`docker compose up`)

## Step 1: Enable Streamer.bot WebSocket

1. In Streamer.bot: **Settings** → **WebSocket Server**.
2. Enable the WebSocket server.
3. Note the port (default: `8080`).
4. Note the endpoint path (default: `/`).

## Step 2: Configure Rikumi

In Rikumi's Settings → Integrations → Streamer.bot:

1. Enable Streamer.bot.
2. URL: `ws://host.docker.internal:8080` (or your Streamer.bot machine's IP).
3. The whitelist controls which Streamer.bot actions Rikumi is allowed to fire.

## Step 3: Create Streamer.bot Actions

In Streamer.bot, create actions you want Rikumi to be able to fire. Examples:

- **"Celebrate Sub"** — plays a celebration sound + confetti animation
- **"Play SFX"** — plays a sound effect (parameterized by `sfx_name`)
- **"Switch Scene"** — switches the OBS scene (if Streamer.bot is also connected to OBS)

## Step 4: Whitelist Actions

Rikumi's Streamer.bot integration has a whitelist of actions she's allowed to fire. The default whitelist includes:

- `GetActions` — list all configured actions
- `DoAction` — fire a named action by ID or name
- `GetEvents` — list recent events
- `SubscribeEvents` — subscribe to event broadcasts
- `UnsubscribeEvents` — unsubscribe
- `GetSources` — list configured sources
- `GetOutputs` — list configured outputs

To add custom actions to the whitelist, edit `streamerbot.whitelist` in the JSON config (Settings → Integrations → Streamer.bot, or `POST /api/config/streamerbot.whitelist`).

## Step 5: Query Available Actions

```bash
curl http://localhost:8765/api/streamerbot/actions
```

Returns the full list of known actions with each marked enabled/disabled based on the current whitelist.

## Step 6: How Rikumi Fires Actions

Rikumi (via Hermes Agent) can emit `[STREAMERBOT:action=...]` triggers in her responses. For example, when a mass gift sub happens, she might say:

```
[STREAMERBOT:action=DoAction,name=Celebrate Sub]
[TTS:emotion=excited,priority=critical,animation=surprise]WAIT. 20 GIFTED SUBS?! ZACHARY ARE YOU SEEING THIS?![/TTS]
```

The backend parses the `[STREAMERBOT:...]` trigger, checks the whitelist, and fires the action via the Streamer.bot WebSocket.

## Step 7: Event Subscription (incoming events)

Rikumi also subscribes to event broadcasts from Streamer.bot. When Streamer.bot sees an event (sub, follow, donation, etc.), it's forwarded to Rikumi's event listeners. This means you can use Streamer.bot as your event source instead of (or in addition to) the REST API.

To fire an event via the REST API instead:

```bash
curl -X POST http://localhost:8765/api/event \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "new_subscriber",
    "platform": "twitch",
    "username": "CoolCat42",
    "data": { "tier": 1 }
  }'
```

## Troubleshooting

### Rikumi can't connect to Streamer.bot
- Check Streamer.bot's WebSocket server is enabled.
- Check the URL is correct (use `host.docker.internal` if Rikumi is in Docker + Streamer.bot is on the host).
- Check the port (default 8080).
- Check firewall rules allow the connection.

### Actions aren't firing
- Check the action is on the whitelist (`GET /api/streamerbot/actions`).
- Check the action name in the `[STREAMERBOT:action=DoAction,name=...]` trigger matches a real action in Streamer.bot.
- Check the Streamer.bot WebSocket connection is established (Settings → Integrations → Streamer.bot shows connection status).
