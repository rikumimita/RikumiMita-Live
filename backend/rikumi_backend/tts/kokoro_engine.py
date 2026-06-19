"""Kokoro-FastAPI TTS engine — fastest open-source voice cloning, low latency.

Runs in its own Docker container (kokoro:8880) exposing a simple HTTP API:
  POST /v1/audio/speech  (OpenAI-compatible)
    body: { "model": "kokoro", "input": "text", "voice": "af_heart", "speed": 1.0 }
    returns: audio/mpeg bytes

For voice CLONING, Kokoro uses a voice file (a short wav of the target voice).
We POST the reference audio to /v1/voices/clone once on first use, then use
the returned voice ID for subsequent synth calls. The reference audio lives at
/assets/voices/RikumiMita-Short.wav (configurable via tts.reference_audio).

Kokoro is ~3x faster than VibeVoice on equivalent hardware, with comparable
quality. CPU-only mode runs at ~1x realtime on a modern laptop; GPU mode is
~50x realtime on an A10.
"""
from __future__ import annotations

import base64
import time
from typing import Any

import httpx

from .base import SynthResult, TTSEngine, estimate_duration_ms


class KokoroEngine(TTSEngine):
    name = "kokoro"
    clones = True

    def __init__(self, url: str, voice: str = "af_heart", reference_audio: str | None = None) -> None:
        self.url = url.rstrip("/")
        self.voice = voice
        self.reference_audio = reference_audio
        self._cloned_voice_id: str | None = None
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=4.0))

    async def _ensure_cloned_voice(self) -> str:
        """Clone the reference voice if we haven't yet. Returns the voice ID."""
        if self._cloned_voice_id:
            return self._cloned_voice_id
        if not self.reference_audio:
            return self.voice  # fall back to a built-in voice
        try:
            # Read the reference audio and POST it to the clone endpoint.
            with open(self.reference_audio, "rb") as f:
                files = {"file": ("reference.wav", f, "audio/wav")}
                resp = await self._client.post(
                    f"{self.url}/v1/voices/clone",
                    files=files,
                    data={"name": "rikumi"},
                )
                resp.raise_for_status()
                data = resp.json()
                self._cloned_voice_id = data.get("voice_id") or data.get("id") or "rikumi"
                print(f"[Kokoro] cloned voice id: {self._cloned_voice_id}")
                return self._cloned_voice_id
        except Exception as e:
            print(f"[Kokoro] clone failed ({e!r}); using built-in voice {self.voice}")
            return self.voice

    async def synth(self, text: str, emotion: str = "happy", voice: str | None = None, reference: str | None = None) -> SynthResult:
        t0 = time.time()
        # Use the cloned voice if we have one, else the configured voice.
        v = voice or await self._ensure_cloned_voice()
        payload: dict[str, Any] = {
            "model": "kokoro",
            "input": text,
            "voice": v,
            # The bundled kokoro server returns WAV (soundfile MP3 support is
            # spotty across builds). WAV is universal — the Rikumi frontend's
            # RemoteTTS plays whatever we return.
            "response_format": "wav",
        }
        try:
            resp = await self._client.post(f"{self.url}/v1/audio/speech", json=payload)
            resp.raise_for_status()
            audio = resp.content
            mime = resp.headers.get("content-type", "audio/wav")
        except Exception as e:
            print(f"[Kokoro] synth failed ({e!r}); falling back to silence")
            from .silence_engine import SilenceEngine
            return await SilenceEngine().synth(text, emotion=emotion)
        elapsed_ms = int((time.time() - t0) * 1000)
        return SynthResult(
            audio_b64=base64.b64encode(audio).decode("ascii"),
            mime=mime,
            duration_ms=estimate_duration_ms(text),
        )

    async def close(self) -> None:
        await self._client.aclose()
