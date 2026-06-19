"""Always-available fallback engine: emits a silent WAV sized to the line's duration.

Keeps the pipeline working with zero deps/network (lip-sync stays closed, no audio).
Real voices come from the edge / kokoro / vibevoice / qwen3 engines.
"""
from __future__ import annotations

import base64
import struct

from .base import SynthResult, TTSEngine, estimate_duration_ms

_RATE = 16000


def _silent_wav(duration_ms: int) -> bytes:
    n = int(_RATE * duration_ms / 1000)
    data = b"\x00\x00" * n  # 16-bit mono silence
    header = b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, _RATE, _RATE * 2, 2, 16)
    header += b"data" + struct.pack("<I", len(data))
    return header + data


class SilenceEngine(TTSEngine):
    name = "silence"

    async def synth(self, text, emotion="happy", voice=None, reference=None) -> SynthResult:
        dur = estimate_duration_ms(text)
        return SynthResult(base64.b64encode(_silent_wav(dur)).decode("ascii"), "audio/wav", dur)
