# Chat Context Template

Assembled per chat message before generation:

```
[MEMORY_SYSTEM.md rules]
[per-user file: platforms/{platform}/users/{username}.md]
[global memories: global/*]
[session context: sessions/current_session.md — last 10–15 messages]

User ({platform}/{username}): {message}

Respond as Rikumi in 2–3 sentences, in character, wrapped in a [TTS:...] trigger.
```
