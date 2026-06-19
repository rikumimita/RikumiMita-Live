"""Dot-TTS engine — voice cloning via the dots.tts-soar model.

Calls the Dot-TTS server (services/tts/) which uses the dots.tts-soar model
for TRUE voice cloning from a reference audio file.

API:
  POST /v1/voices/clone  — upload reference audio → returns voice id
  POST /v1/audio/speech  — OpenAI-compatible TTS with voice cloning
"""
from __future__ import annotations

import base64
import time

import httpx

from .base import SynthResult, TTSEngine, estimate_duration_ms


class DotTTSEngine(TTSEngine):
    name = "dot-tts"
    clones = True

    def __init__(self, url: str, reference_audio: str | None = None) -> None:
        self.url = url.rstrip("/")
        self.reference_audio = reference_audio
        self.voice_label = "rikumi"
        self._voice_uploaded = False
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=5.0))

    async def _upload_reference(self) -> bool:
        if self._voice_uploaded:
            return True
        if not self.reference_audio:
            return False
        try:
            with open(self.reference_audio, "rb") as f:
                files = {"file": ("reference.wav", f, "audio/wav")}
                data = {"name": self.voice_label}
                resp = await self._client.post(
                    f"{self.url}/v1/voices/clone",
                    files=files,
                    data=data,
                )
                if not resp.ok:
                    print(f"[DotTTS] upload failed: {resp.status_code}")
                    return False
            self._voice_uploaded = True
            print(f"[DotTTS] reference uploaded as voice '{self.voice_label}'")
            return True
        except Exception as e:
            print(f"[DotTTS] upload failed: {e!r}")
            return False

    async def synth(self, text: str, emotion: str = "happy", voice: str | None = None, reference: str | None = None) -> SynthResult:
        t0 = time.time()
        has_voice = await self._upload_reference()
        if not has_voice:
            raise RuntimeError("Dot-TTS: could not upload reference audio")

        payload = {
            "model": "dot-tts",
            "input": text,
            "voice": voice or self.voice_label,
            "response_format": "wav",
        }
        try:
            resp = await self._client.post(f"{self.url}/v1/audio/speech", json=payload)
            if not resp.ok:
                raise RuntimeError(f"Dot-TTS returned {resp.status_code}")
            audio = resp.content
            mime = resp.headers.get("content-type", "audio/wav")
        except Exception as e:
            print(f"[DotTTS] synth failed ({e!r}); falling back to silence")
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
