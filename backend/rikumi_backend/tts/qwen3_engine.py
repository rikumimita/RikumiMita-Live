"""Qwen3 TTS engine — Alibaba's Qwen3-Audio model for voice cloning.

Runs as a separate HTTP service (default: http://qwen3:7861). High quality
multilingual TTS with voice cloning support. Slower than Kokoro.

This is a stub — install the Qwen3-Audio server separately and point
`qwen3_url` at it. Falls back to silence if the server isn't reachable.
"""
from __future__ import annotations

import base64
import time
from typing import Any

import httpx

from .base import SynthResult, TTSEngine, estimate_duration_ms


class Qwen3Engine(TTSEngine):
    name = "qwen3"
    clones = True

    def __init__(self, url: str, reference_audio: str | None = None) -> None:
        self.url = url.rstrip("/")
        self.reference_audio = reference_audio
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=5.0))

    async def synth(self, text: str, emotion: str = "happy", voice: str | None = None, reference: str | None = None) -> SynthResult:
        t0 = time.time()
        ref_path = reference or self.reference_audio
        ref_b64 = ""
        if ref_path:
            try:
                with open(ref_path, "rb") as f:
                    ref_b64 = base64.b64encode(f.read()).decode("ascii")
            except OSError:
                pass
        payload = {
            "text": text,
            "reference_audio": ref_b64,
            "emotion": emotion,
        }
        try:
            resp = await self._client.post(f"{self.url}/v1/audio/speech", json=payload)
            resp.raise_for_status()
            audio = resp.content
            mime = resp.headers.get("content-type", "audio/wav")
        except Exception as e:
            print(f"[Qwen3] synth failed ({e!r}); falling back to silence")
            from .silence_engine import SilenceEngine
            return await SilenceEngine().synth(text, emotion=emotion)
        return SynthResult(
            audio_b64=base64.b64encode(audio).decode("ascii"),
            mime=mime,
            duration_ms=estimate_duration_ms(text),
        )

    async def close(self) -> None:
        await self._client.aclose()
