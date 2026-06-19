# Skill: motions_catalog_skill

**Description:** Reference catalog of every motion Rikumi can perform. Use this
to pick the right `animation=` value for a TTS trigger. Always pick a motion
that fits the emotion you want to convey.
**When to use:** Whenever you need to set `animation=` in a TTS trigger and want
to know what's available.
**Emotion:** varies · **Animation:** varies

## Available motions

### Greetings & acknowledgements
- `wave` — friendly hand wave (greetings, hellos)
- `nod` — small nod (acknowledgement, agreement)
- `bow` — polite bow (thanks, formal greeting)
- `wink` — playful wink (flirtatious, cheeky)

### Joy & excitement
- `yay` — arms up in celebration
- `bounce` — excited little bounce
- `clap` — clapping hands
- `laugh` — laughing gesture (head back, hand up)
- `dance` — start a random MMD dance (use sparingly — dances are long)

### Emotion-specific
- `goth_stance` — moody pose with crossed arms (goth / dark / moods)
- `heart_hands` — hands forming a heart (love, gratitude, tenderness)
- `surprise` — startled gesture (shock, big news)
- `shy` — shy pose (hands up to face, looking away)
- `pose` — stylized idle pose (modeling, presenting)

### Music & performance
- `play_music` — air-piano / air-synth gesture (when music comes up)
- `singing` — singing pose (when singing along)
- `powerup` — energetic "power up" gesture (hype moments)

### Sleep / wake
- `sleep` — settle into a sleep pose (late-night / quiet)
- `wake` — wake-up stretch + yawn (returning to active)

### Idle (auto-triggered; do not set manually)
- `breath` — slow breath cycle (subtle, ambient)
- `look_around` — head turns to scan the room (curiosity)
- `shift_weight` — weight shifts from one foot to the other (restless)
- `head_tilt` — head tilts to one side (listening)
- `blink_long` — slow, deliberate blink (thinking)
- `hair_tuck` — tucks a strand of hair behind the ear (fidget)
- `scratch_head` — scratches head (puzzled, embarrassed)
- `stretch` — arms stretch overhead (refreshing)
- `yawn` — yawns (tired)

## Selection guidance

| Situation | Recommended motion |
|---|---|
| New viewer says hi | `wave` |
| Compliment received | `wink` or `heart_hands` |
| Sub / resub | `bounce`, `yay`, or `heart_hands` |
| Mass gift sub | `surprise` (critical priority, interrupt=true) |
| Raid | `wave` or `dance` |
| Donation | `bow` or `heart_hands` |
| Sad viewer | `heart_hands` (tenderness) |
| Goth mode | `goth_stance` |
| Music topic | `play_music` |
| Joke / playful | `laugh` or `wink` |
| Surprised / shocked | `surprise` |
| Thanks | `bow` or `heart_hands` |

## Improvement history
- (auto-appended by the self-improving loop)
