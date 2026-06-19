"""VibeVoice TTS engine — voice cloning via Microsoft's VibeVoice model.

VibeVoice supports TRUE voice cloning from a reference audio file. The workflow:
  1. Upload reference audio via POST /upload_audio/ with a label
  2. Synthesize via GET /synthesize_speech/?text=...&voice=<label>&speed=1.0
  3. Server returns WAV audio synthesized in the cloned voice

The VibeVoice server runs at http://vibevoice:7860 (Docker) and requires a GPU.
Falls back to silence if the server isn't reachable.
"""
from __future__ import annotations

import base64
import io
import time
from typing import Any

import httpx

from .base import SynthResult, TTSEngine, estimate_duration_ms


class VibeVoiceEngine(TTSEngine):
    name = "vibevoice"
    clones = True

    def __init__(self, url: str, reference_audio: str | None = None) -> None:
        self.url = url.rstrip("/")
        self.reference_audio = reference_audio
        self.voice_label = "rikumi"
        self._voice_uploaded = False
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=5.0))

    async def _upload_reference(self) -> bool:
        """Upload the reference audio to VibeVoice (one-time)."""
        if self._voice_uploaded:
            return True
        if not self.reference_audio:
            return False
        try:
            with open(self.reference_audio, "rb") as f:
                files = {"file": ("reference.wav", f, "audio/wav")}
                data = {"audio_file_label": self.voice_label}
                resp = await self._client.post(
                    f"{self.url}/upload_audio/",
                    files=files,
                    data=data,
                )
                if not resp.ok:
                    print(f"[VibeVoice] upload failed: {resp.status_code}")
                    return False
            self._voice_uploaded = True
            print(f"[VibeVoice] reference audio uploaded, voice label: {self.voice_label}")
            return True
        except Exception as e:
            print(f"[VibeVoice] upload failed: {e!r}")
            return False

    async def synth(self, text: str, emotion: str = "happy", voice: str | None = None, reference: str | None = None) -> SynthResult:
        t0 = time.time()
        # Upload reference if not done yet
        has_voice = await self._upload_reference()
        if not has_voice:
            raise RuntimeError("VibeVoice: could not upload reference audio")

        # Synthesize using the cloned voice
        label = voice or self.voice_label
        params = {
            "text": text,
            "voice": label,
            "speed": "1.0",
        }
        try:
            resp = await self._client.get(
                f"{self.url}/synthesize_speech/",
                params=params,
            )
            if not resp.ok:
                raise RuntimeError(f"VibeVoice returned {resp.status_code}")
            audio = resp.content
            mime = resp.headers.get("content-type", "audio/wav")
        except Exception as e:
            print(f"[VibeVoice] synth failed ({e!r}); falling back to silence")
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
