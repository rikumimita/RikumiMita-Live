"""TTS engine interface + shared helpers."""
from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass

# Emoji / emotes are stripped before synthesis so the voice never reads them aloud.
_EMOTE_RE = re.compile(
    "[\U0001F1E6-\U0001F1FF\U0001F300-\U0001FAFF\U00002600-\U000027BF"
    "\U0001F3FB-\U0001F3FF\U0000FE0F\U000020E3\U0000200D\U00002190-\U000021FF\U00002B00-\U00002BFF]",
    flags=re.UNICODE,
)


def strip_emotes(text: str) -> str:
    return re.sub(r"\s{2,}", " ", _EMOTE_RE.sub("", text)).strip()


def estimate_duration_ms(text: str) -> int:
    words = len([w for w in text.strip().split() if w])
    ms = int(words / 165 * 60_000)
    return max(900, min(18_000, ms))


# Per-emotion prosody (rate, pitch) — used by engines that support SSML-style modulation.
EMOTION_VOICE: dict[str, tuple[str, str]] = {
    "happy": ("+12%", "+12Hz"),
    "excited": ("+18%", "+22Hz"),
    "sad": ("-10%", "-12Hz"),
    "goth": ("-6%", "-8Hz"),
    "thinking": ("-6%", "+0Hz"),
    "tender": ("-4%", "+2Hz"),
    "shy": ("-2%", "+8Hz"),
    "playful": ("+12%", "+14Hz"),
    "surprised": ("+16%", "+22Hz"),
    "grateful": ("+0%", "+4Hz"),
}


@dataclass
class SynthResult:
    audio_b64: str
    mime: str
    duration_ms: int


class EngineUnavailable(RuntimeError):
    """Raised when an engine's deps/models aren't installed so the factory can fall back."""


class TTSEngine(ABC):
    name: str = "base"
    #: whether this engine clones from a reference audio file
    clones: bool = False

    @abstractmethod
    async def synth(
        self, text: str, emotion: str = "happy", voice: str | None = None, reference: str | None = None
    ) -> SynthResult:
        ...
