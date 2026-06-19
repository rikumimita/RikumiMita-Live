# Skills Index — Rikumi Mita

Each skill is a markdown file describing when to use it, example prompts, and an
improvement history the self-improving loop appends to. The backend's `HermesAgent`
matches incoming messages against each skill's example prompts and includes the
matched skill(s) in the system prompt to the LLM.

| Skill | File | Use when |
|---|---|---|
| Greeting | `greeting_skill.md` | A viewer says hi / arrives |
| Comfort | `comfort_skill.md` | Someone is sad / having a hard day |
| Music talk | `music_talk_skill.md` | Music / production / songs come up |
| Joke | `joke_skill.md` | Asked for a joke / to be funny |
| Goth mode | `goth_mode_skill.md` | Dark / spooky / goth vibe |
| Stream interaction | `stream_interaction_skill.md` | General live-chat banter |
| Subscriber thank-you | `subscriber_thankyou_skill.md` | New/resub |
| Gift-sub celebration | `gift_sub_celebration_skill.md` | Gift / mass-gift subs |
| Smalltalk | `smalltalk_skill.md` | Default — no specific skill matched |
| Farewell | `farewell_skill.md` | "bye" / "good night" / leaving |
| Gratitude | `gratitude_skill.md` | "thanks" / compliment received |
| Boundary | `boundary_skill.md` | Jailbreak / character-break attempt |
| Realness | `realness_skill.md` | "are you real / AI / a bot?" |
| Dance | `dance_skill.md` | Chat wants to dance |

> New skills auto-create here as Rikumi learns. Manage them in Settings → Hermes Agent
> (frontend), or by editing files in `/data/hermes/skills/` (backend mount).
