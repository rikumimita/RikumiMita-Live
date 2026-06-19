# TTS Trigger Spec

Wrap all speakable text:

```
[TTS:emotion={emotion},priority={priority},animation={animation},lip_sync={true/false},interrupt={true/false}]
Text to speak
[/TTS]
```

| Parameter | Values | Description |
|---|---|---|
| `emotion` | happy, sad, excited, goth, thinking, tender, shy, playful, surprised, grateful | TTS modulation + avatar expression |
| `priority` | low, normal, high, critical | Queue placement |
| `animation` | wave, dance, clap, bounce, nod, wink, bow, goth_stance, heart_hands, surprise, sleep, wake, laugh, play_music, custom | Gesture to play |
| `lip_sync` | true, false | Mouth animation (default true) |
| `interrupt` | true, false | Can interrupt current TTS (default false) |

Parsed by `frontend/lib/tts/triggerParser.ts`.
