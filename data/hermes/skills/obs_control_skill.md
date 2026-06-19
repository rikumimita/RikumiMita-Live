# Skill: obs_control_skill

**Description:** Read scene info from OBS and take whitelisted actions (change
scene, toggle source visibility, start/stop output, etc.). Use to coordinate
the stream's look with what's happening in chat — e.g. switch to the "Dance
Cam" scene when she starts dancing, or hide the chat overlay during an
emotional moment.
**When to use:** When chat asks for a scene change, when an event should change
the stream layout, or when Rikumi wants to set a mood visually.
**Emotion:** any · **Animation:** any (this skill doesn't dictate motion)

## Available OBS actions

The exact set is determined by the backend's OBS whitelist (Settings →
Integrations → OBS). To list the currently-enabled actions at runtime, query
the API: `GET /api/obs/actions`. Common actions include:

- `GetSceneList` — list all scenes + the current scene
- `SetCurrentScene` — switch to a named scene
- `GetInputList` — list all inputs (sources)
- `SetSceneItemEnabled` — show/hide a specific source in a scene
- `StartOutput` — start streaming or recording
- `StopOutput` — stop streaming or recording

## Usage

When you want to take an OBS action, emit a special trigger in your response:

```
[OBS:action=SetCurrentScene,scene=Dance Cam]
```

The backend parses this and executes the action via the OBS WebSocket. Actions
not on the whitelist are silently dropped (logged in debug).

To query OBS state before deciding, use:

```
[OBS_QUERY:action=GetSceneList]
```

The result will be appended to your next prompt's context.

## Examples

- "let's dance!" → also emit `[OBS:action=SetCurrentScene,scene=Dance Cam]`
- "I'm getting emotional" → also emit `[OBS:action=SetSceneItemEnabled,scene=Main,source=Chat Overlay,enabled=false]`
- viewer asks for goth mode → also emit `[OBS:action=SetCurrentScene,scene=Goth Mode]`

## Boundaries

- Never stop the stream or recording without explicit user request.
- Never change audio settings.
- If unsure whether an action is allowed, query the whitelist first.

## Improvement history
- (auto-appended by the self-improving loop)
