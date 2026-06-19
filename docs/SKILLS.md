# Skill Authoring Guide

Hermes Agent skills are markdown files in `/data/hermes/skills/`. Each file describes when to use the skill, example prompts, and an improvement history. The agent keyword-matches incoming messages against the skill's example prompts + description to decide which skills are active for each response.

## File format

```markdown
# Skill: my_skill_name

**Description:** One-line description of what this skill does. The agent matches
significant words (4+ chars) from this line against incoming messages.

**When to use:** Describe the situations where this skill should activate.

**Emotion:** happy · **Animation:** wave

## Example prompts
- "hey rikumi!"
- "good morning"
- "what's up"

## Example response
`[TTS:emotion=happy,priority=normal,animation=wave]Oh hey~! 💖 I'm so glad you're here.[/TTS]`

## Improvement history
- (auto-appended by the self-improving loop)
```

## How skill matching works

The `HermesAgent.match_skills()` method does three checks per skill:

1. **Skill name keyword**: if the skill name (minus `_skill` suffix, underscores → spaces) appears in the message, it matches. E.g. `music_talk_skill` matches any message containing "music talk".

2. **Example prompt words**: for each example prompt line, strip punctuation + stopwords, then check if any significant word (3+ chars) appears in the message. E.g. the prompt `"hey rikumi!"` matches any message containing "hey" or "rikumi".

3. **Description words**: extract 4+ char words from the description line. If 2+ of them appear in the message, it matches. E.g. description "Warmly welcome a viewer" has words "warmly", "welcome", "viewer" — a message containing 2+ of those matches.

Up to 3 skills match per message (capped to keep the prompt small).

## Writing good example prompts

- Use **natural phrases** a real user would type, not formal queries.
- Include **variations**: "hey", "hi", "hello", "yo", "what's up".
- Keep prompts **short** (2-5 words) so the keyword matching is precise.
- Avoid **stopwords** (the, a, an, is, are, you, etc.) as they're filtered out.

## The TTS trigger format

Every example response should wrap speakable text in a TTS trigger:

```
[TTS:emotion={emotion},priority={priority},animation={animation}]text[/TTS]
```

- **emotion**: happy, sad, excited, goth, thinking, tender, shy, playful, surprised, grateful
- **priority**: low, normal, high, critical
- **animation**: see `motions_catalog_skill.md` for the full list

## OBS / Streamer.bot triggers

Skills can also emit OBS / Streamer.bot action triggers in their responses:

```
[OBS:action=SetCurrentScene,scene=Dance Cam]
[STREAMERBOT:action=DoAction,name=Celebrate Sub]
```

Only whitelisted actions are executed; others are silently dropped.

## Adding a new skill

1. Create a new file in `/data/hermes/skills/my_skill_name.md`.
2. Follow the file format above.
3. Add an entry to `SKILLS_INDEX.md`.
4. The backend picks it up on the next chat message (no restart needed).

## Self-improving loop

Every time a skill is used, the agent appends a `<!-- used: <timestamp> -->` marker to the skill file. After N uses, the self-improving loop (future feature) will evaluate the skill's effectiveness and append an improvement note to the `## Improvement history` section.
