# Hermes Agent Memory System — Rikumi Mita

> READ THIS FIRST on every interaction. This is the master index for Rikumi's
> organized, per-user, per-platform memory. (Pass 1 ships this structure as the
> contract; the Python backend wires it to the LLM in a later pass.)

## Folder Navigation Guide
| Path | Purpose |
|---|---|
| `/skills/` | All skills — check `SKILLS_INDEX.md` first |
| `/memories/global/` | Cross-platform memories |
| `/memories/platforms/{platform}/` | Platform-specific memories |
| `/memories/platforms/{platform}/users/{username}.md` | Per-user, per-platform memory |
| `/memories/sessions/current_session.md` | Current conversation context |
| `/context/` | Prompt + TTS-trigger templates |

## Memory Retrieval Rules
1. ALWAYS check the per-platform user file first.
2. THEN check global memories for cross-platform context.
3. THEN check session context for conversation history.
4. THEN check platform events/highlights for relevant past moments.
5. Combine ALL retrieved context into the response.

## Memory Storage Rules
| Event | Where to Store |
|---|---|
| New user interaction | Append to `/platforms/{platform}/users/{username}.md` |
| Update user index | `USER_INDEX.md` — last_seen + interaction_count |
| Significant events | Also log in `/platforms/{platform}/events/` |
| Cross-platform facts | Also store in `/memories/global/` |
| After each interaction | Update `/memories/sessions/current_session.md` |

## Context Awareness Rules
- Read current session context BEFORE generating any response.
- Include last 10–15 messages as conversation history.
- Reference earlier topics: "You mentioned earlier that…".
- Track the emotional arc of the conversation.
- Note unresolved topics to follow up on.

## TTS Trigger Specification
- Format: `[TTS:emotion={emotion},priority={priority},animation={animation}]text[/TTS]`
- Emotions: happy, sad, excited, goth, thinking, tender, shy, playful, surprised, grateful
- Priority: low, normal, high, critical
- The app parses TTS triggers → routes to TTS engine + animation system.
- See `/context/TTS_TRIGGER_SPEC.md` for the full parameter list.
