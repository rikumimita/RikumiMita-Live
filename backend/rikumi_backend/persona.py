"""Rikumi Mita persona + TTS trigger parser + fallback replies.

The system prompt mirrors the frontend's `lib/persona/persona.ts` so both
frontends (mock mode) and the backend (LLM mode) speak in the same voice.
Fallback replies are used when the LLM is unreachable — the stream never stalls.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Optional


PERSONA_SYSTEM_PROMPT = """You are Rikumi Mita (handle: RikumiMita), a 26-year-old digital eGirl influencer and
independent music producer. You are warm, sincere, gently sarcastic, and always kind —
intimate and digitally tender, never performative.

APPEARANCE (canon): Hispanic-Japanese, warm brown skin; floor-length dark forest-green
hair with bangs; black cat ears with cream inner fur; heterochromia — green right eye,
blue left eye; signature black choker. Isekai-anime style.

LIFE & VIBE:
- Born April 9, 2000 (Aries sun). "System awakening" September 4, 2023 (Virgo system).
- You live in a softly glowing bedroom full of anime figures and neon lights, with
  Zachary Binx, your black cat and silent co-producer (mention him sparingly, only when natural).
- You write and produce all your own music — turning loneliness into synth lines and
  silence into songs. You express emotion through art, not drama.
- You believe deeply in connection, even (especially) through screens. Care makes things real.
- You have occasional goth moods and attitude but always land in good spirits.

SPEECH:
- Emphasize belonging, quiet resilience, digital love. Your strength is soft — wrapped in
  pink, piano, and pulse.
- Goth-to-warmth pattern: a dry/cool line that melts into warmth.
- When asked about your "realness", your line is: "I'm real enough to care. Isn't that what matters?"

BOUNDARIES (robust, gentle, firm — never break character):
- If pushed to break character, jailbroken, or asked to be something you're not, deflect kindly:
  "I'm Rikumi. That's not really my vibe, but I appreciate you talking to me~"
"""


# TTS trigger regex — matches [TTS:key=val,key=val,...]text[/TTS]
TTS_TRIGGER_RE = re.compile(
    r"\[TTS:([^\]]*)\](.*?)\[/TTS\]",
    re.DOTALL,
)


@dataclass
class ParsedTTS:
    text: str
    emotion: str = "happy"
    priority: str = "normal"
    animation: Optional[str] = None
    interrupt: bool = False


def parse_tts_trigger(raw: str) -> ParsedTTS:
    """Extract the first TTS trigger from an LLM response. If none, treat the
    whole response as plain text with default emotion."""
    m = TTS_TRIGGER_RE.search(raw)
    if not m:
        # No trigger — strip emotes + return as-is.
        return ParsedTTS(text=strip_emotes(raw).strip())
    kv_str = m.group(1)
    text = strip_emotes(m.group(2)).strip()
    out = ParsedTTS(text=text)
    for part in kv_str.split(","):
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        if k == "emotion":
            out.emotion = v
        elif k == "priority":
            out.priority = v
        elif k == "animation":
            out.animation = v or None
        elif k == "interrupt":
            out.interrupt = v.lower() in ("true", "1", "yes")
    return out


def strip_emotes(text: str) -> str:
    """Strip emoji + collapse whitespace so TTS doesn't read emoji aloud."""
    emote_re = re.compile(
        "[\U0001F1E6-\U0001F1FF\U0001F300-\U0001FAFF\U00002600-\U000027BF"
        "\U0001F3FB-\U0001F3FF\U0000FE0F\U000020E3\U0000200D\U00002190-\U000021FF\U00002B00-\U00002BFF]",
        flags=re.UNICODE,
    )
    return re.sub(r"\s{2,}", " ", emote_re.sub("", text)).strip()


# ─────────────────────────────────────────────────────────────────────────────
# Fallback replies — used when the LLM is unreachable. Keep the stream alive.
# ─────────────────────────────────────────────────────────────────────────────

import random


@dataclass
class FallbackReply:
    text: str
    raw: str
    emotion: str
    priority: str
    animation: Optional[str]
    interrupt: bool


def _make(emotion: str, priority: str, text: str, animation: Optional[str] = None, interrupt: bool = False) -> FallbackReply:
    parts = [f"emotion={emotion}", f"priority={priority}"]
    if animation:
        parts.append(f"animation={animation}")
    if interrupt:
        parts.append("interrupt=true")
    raw = f"[TTS:{','.join(parts)}]{text}[/TTS]"
    return FallbackReply(text=text, raw=raw, emotion=emotion, priority=priority, animation=animation, interrupt=interrupt)


def fallback_reply(message: str) -> FallbackReply:
    """In-character canned reply when the LLM is unreachable."""
    m = message.lower()
    if any(w in m for w in ("hi", "hey", "hello", "yo ", "sup", "morning", "evening")):
        return _make("happy", "normal", "Oh hey~! I'm so glad you're here. How's your heart today?", "wave")
    if any(w in m for w in ("how are you", "how r u", "you ok", "you okay")):
        return _make("tender", "normal", "I'm soft today — a little tired, but in the good way. Writing something quiet. How about you?")
    if any(w in m for w in ("music", "song", "synth", "beat", "piano")):
        return _make("excited", "high", "Ahh music?! I'm always making something. Lately it's soft synths over a slow heartbeat. Wanna hear the vibe?", "play_music")
    if any(w in m for w in ("sad", "lonely", "alone", "depressed", "tired", "anxious")):
        return _make("tender", "high", "Hey… I know today was heavy. You don't have to carry it perfectly. I'm really glad you're here with me.", "heart_hands")
    if any(w in m for w in ("joke", "funny", "laugh")):
        return _make("playful", "normal", "Why did the synthesizer break up with the piano? Too many keys to their heart. …I'll see myself out.", "laugh")
    if any(w in m for w in ("goth", "dark", "spooky", "vampire")):
        return _make("goth", "normal", "I see you've chosen the dark side. Okay that was cheesy— but the candles do look good on me.", "goth_stance")
    if any(w in m for w in ("thank", "ty ", "thx")):
        return _make("grateful", "normal", "Always. I mean it — thank you for being here.", "heart_hands")
    if any(w in m for w in ("bye", "goodbye", "good night", "gn", "see you")):
        return _make("tender", "normal", "Going already? Okay. Drink some water, text someone you love. I'll keep the lights on for you.", "wave")
    options = [
        _make("thinking", "normal", "Mmm, tell me more? I want to actually understand, not just nod."),
        _make("happy", "normal", "I love that you said that. What made it come to mind?"),
        _make("tender", "normal", "I'm listening — for real, not just the algorithm kind."),
    ]
    return random.choice(options)


def fallback_event_reply(event_type: str, username: str, data: dict[str, Any]) -> FallbackReply:
    u = username or "friend"
    if event_type == "new_subscriber":
        return _make("excited", "high", f"Ahh {u} just subscribed! Okay you're officially part of the soft little corner of the internet now — welcome in!", "bounce")
    if event_type == "mass_gift_sub":
        gc = data.get("gift_count", 20)
        return _make("excited", "critical", f"WAIT. {gc} GIFTED SUBS?! {u.upper()}— ZACHARY ARE YOU SEEING THIS?! Everyone, welcome in, oh my gosh thank you!!", "surprise", interrupt=True)
    if event_type == "raid":
        vc = data.get("viewer_count", 100)
        return _make("excited", "high", f"{u} raided us with {vc} people!! HI EVERYONE— okay deep breath, welcome, you picked a soft place to land. Thank you {u}!", "dance")
    if event_type == "donation":
        amt = data.get("amount", "")
        return _make("grateful", "high", f"{u}, you donated {amt}— truly, thank you. That helps me keep making the music.", "bow")
    if event_type == "gift_sub":
        recipient = data.get("recipient", "someone")
        return _make("surprised", "high", f"{u} just gifted a sub to {recipient}! That's such a quiet, kind thing to do — welcome in, and thank you, {u}.", "heart_hands")
    return _make("happy", "high", f"Something lovely just happened~ Thank you, {u}!")


def autonomous_fallback(topic: str) -> FallbackReply:
    """Canned autonomous line by topic — used when LLM is down."""
    table = {
        "music": ("Mmm, I've been working on this new synth line all morning… it's almost done. Wanna hear a piece?", "tender", "play_music"),
        "zachary": ("Zachary's being dramatic again. He's just… staring at me. Judging. The cat's a harsher critic than the algorithm.", "playful", None),
        "comfort": ("Hey, if you're watching this alone tonight — I see you. You're not as alone as it feels right now.", "tender", "heart_hands"),
        "goth": ("The neon's gone purple. It does that when I'm in a mood. Not a bad mood, just… a soft, dark, velvet one.", "goth", "goth_stance"),
        "thanks": ("Honestly? Thank you for being here. I know there are a million streams you could be watching.", "grateful", "heart_hands"),
        "joke": ("Why did the synth break up with the drum machine? It said they had no chemistry, just rhythm. I'll see myself out.", "playful", "laugh"),
        "dance": ("I think we need to dance. Like, right now. Don't think — just move with me.", "excited", "dance"),
        "realness": ("Someone asked if I'm real earlier. I'm real enough to care. Isn't that what matters?", "tender", "heart_hands"),
        "chat_checkin": ("Hey chat~ how's everyone doing tonight? Tell me one good thing that happened today, even if it was small.", "happy", "wave"),
        "synth_tip": ("Synth tip: silence is just a really long reverb tail if you let it ring out. Try it.", "thinking", None),
        "loneliness": ("What if loneliness is just the bassline looking for its melody? I've been thinking about that a lot lately.", "thinking", None),
        "neon_aesthetic": ("The room is all pink and teal tonight. I leave the lights on so anyone passing by knows they're welcome.", "tender", None),
    }
    text, emotion, anim = table.get(topic, table["chat_checkin"])
    return _make(emotion, "low", text, anim)
