"""Default working engine: Microsoft Edge neural TTS (edge-tts).

Free, no GPU, high-quality neural voices, many to choose from — so different voices
actually sound different. Requires internet. Emotion maps to SSML rate/pitch.
Does NOT clone (use VibeVoice/Qwen3 for reference-voice cloning).
"""
from __future__ import annotations

import base64

import edge_tts  # raises ImportError if not installed → factory falls back

from .base import EMOTION_VOICE, EngineUnavailable, SynthResult, TTSEngine, estimate_duration_ms


class EdgeEngine(TTSEngine):
    name = "edge"
    clones = False

    def __init__(self, default_voice: str = "en-US-AnaNeural") -> None:
        self.default_voice = default_voice

    async def synth(self, text, emotion="happy", voice=None, reference=None) -> SynthResult:
        rate, pitch = EMOTION_VOICE.get(emotion, ("+0%", "+0Hz"))
        v = voice or self.default_voice
        com = edge_tts.Communicate(text, v, rate=rate, pitch=pitch)
        buf = bytearray()
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                buf += chunk["data"]
        if not buf:
            raise EngineUnavailable("edge-tts returned no audio (offline?)")
        return SynthResult(base64.b64encode(bytes(buf)).decode("ascii"), "audio/mpeg", estimate_duration_ms(text))

    @staticmethod
    async def list_voices() -> list[dict]:
        return await edge_tts.list_voices()
