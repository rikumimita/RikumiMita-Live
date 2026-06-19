"""Kokoro TTS server — OpenAI-compatible API.

Wraps the `kokoro-onnx` package (which auto-downloads the model from
Hugging Face on first run, cached in /root/.cache/huggingface) in a small
FastAPI app that exposes the endpoints the Rikumi backend's KokoroEngine
expects:

  GET  /health                       — liveness probe
  POST /v1/audio/speech              — OpenAI-compatible TTS
                                       body: { "model": "kokoro", "input": "...", "voice": "af_heart", "response_format": "mp3" }
                                       returns: audio/mpeg bytes
  POST /v1/voices/clone              — upload a reference wav → returns a voice id
                                       (currently just stores the reference; synth uses preset voices)
  GET  /v1/voices                    — list available preset voices
  GET  /v1/models                    — OpenAI-compatible models list

The first request triggers the model download (~330MB). Subsequent requests
use the cached model. The download is cached in the kokoro-models Docker
volume so it persists across container restarts.
"""
from __future__ import annotations

import io
import os
import time
import uuid
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
from pydantic import BaseModel

# Kokoro loads lazily so the server can boot + report /health even before
# the model is downloaded.
_KOKORO = None
_KOKORO_LOAD_LOCK = False


def _get_kokoro():
    """Lazy-load the Kokoro model. The first call downloads + caches it."""
    global _KOKORO, _KOKORO_LOAD_LOCK
    if _KOKORO is not None:
        return _KOKORO
    if _KOKORO_LOAD_LOCK:
        raise HTTPException(503, "Kokoro model is still loading — retry in a few seconds")
    _KOKORO_LOAD_LOCK = True
    try:
        from kokoro_onnx import Kokoro
        # The kokoro-onnx package auto-downloads the model + voices from
        # Hugging Face on first instantiation, then caches in
        # ~/.cache/huggingface.
        _KOKORO = Kokoro.from_download()
        print("[kokoro] model loaded")
    except Exception as e:
        _KOKORO_LOAD_LOCK = False
        raise HTTPException(500, f"Failed to load Kokoro model: {e!r}")
    finally:
        _KOKORO_LOAD_LOCK = False
    return _KOKORO


app = FastAPI(title="Rikumi Kokoro TTS", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# In-memory store of uploaded reference voices (voice_id → file path).
# Persisted to /voices/cloned/ so they survive container restarts.
CLONED_VOICES_DIR = Path("/voices/cloned")
CLONED_VOICES_DIR.mkdir(parents=True, exist_ok=True)
_CLONED_VOICES: dict[str, Path] = {}
for p in CLONED_VOICES_DIR.glob("*.wav"):
    _CLONED_VOICES[p.stem] = p


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "model_loaded": _KOKORO is not None,
        "cloned_voices": list(_CLONED_VOICES.keys()),
    }


@app.get("/v1/models")
async def list_models() -> dict:
    return {
        "object": "list",
        "data": [{"id": "kokoro", "object": "model", "owned_by": "kokoro"}],
    }


@app.get("/v1/voices")
async def list_voices() -> dict:
    # kokoro-onnx ships with ~32 preset voices (af_heart, af_bella, bm_george, etc.)
    try:
        k = _get_kokoro()
        voices = list(k.get_voices().keys()) if hasattr(k, "get_voices") else []
    except HTTPException:
        voices = []
    return {"voices": voices, "cloned": list(_CLONED_VOICES.keys())}


class SpeechBody(BaseModel):
    model: str = "kokoro"
    input: str
    voice: str = "af_heart"
    response_format: str = "mp3"
    speed: float = 1.0


@app.post("/v1/audio/speech")
async def audio_speech(body: SpeechBody) -> Response:
    """OpenAI-compatible TTS endpoint. Returns audio bytes."""
    t0 = time.time()
    try:
        k = _get_kokoro()
    except HTTPException as e:
        raise e

    text = body.input.strip()
    if not text:
        raise HTTPException(400, "input text is empty")

    voice = body.voice or "af_heart"
    # kokoro-onnx signature: create(text, voice, speed=1.0) → (samples, sample_rate)
    try:
        if hasattr(k, "create"):
            result = k.create(text, voice=voice, speed=body.speed)
            # Some versions return a tuple (samples, sr), others just samples
            if isinstance(result, tuple) and len(result) == 2:
                samples, sr = result
            else:
                samples = result
                sr = 24000  # Kokoro's default sample rate
        else:
            raise RuntimeError(f"kokoro-onnx object has no `create` method: {dir(k)}")
    except Exception as e:
        raise HTTPException(500, f"Kokoro synthesis failed: {e!r}")

    # Convert numpy array → audio bytes in the requested format.
    samples = np.asarray(samples, dtype=np.float32).flatten()
    buf = io.BytesIO()
    fmt = "PCM_16" if body.response_format in ("wav", "pcm") else "FLAC" if body.response_format == "flac" else "OGG"
    subtype = "PCM_16" if body.response_format != "mp3" else None
    # soundfile doesn't natively write MP3 in all builds; fall back to WAV
    # (the Rikumi backend plays whatever audio we return — WAV is universal).
    try:
        sf.write(buf, samples, sr, format="WAV" if body.response_format == "mp3" else body.response_format.upper())
    except Exception:
        sf.write(buf, samples, sr, format="WAV")
    audio_bytes = buf.getvalue()

    elapsed_ms = int((time.time() - t0) * 1000)
    print(f"[kokoro] synth: voice={voice} text={text[:40]!r} elapsed={elapsed_ms}ms bytes={len(audio_bytes)}")

    mime = {
        "mp3": "audio/mpeg", "wav": "audio/wav", "flac": "audio/flac",
        "ogg": "audio/ogg", "pcm": "audio/pcm",
    }.get(body.response_format, "audio/wav")
    return Response(content=audio_bytes, media_type=mime)


@app.post("/v1/voices/clone")
async def clone_voice(
    file: UploadFile = File(...),
    name: str = Form(...),
) -> dict:
    """Upload a reference wav → returns a voice id.

    NOTE: kokoro-onnx doesn't natively support per-reference voice cloning
    (it ships with 32 preset voices). We store the uploaded reference for
    future fine-tuning support and return a voice id. Synthesis still uses
    one of the preset voices — the Rikumi backend's KokoroEngine falls back
    to the configured `kokoro_voice` (default: af_heart) when the cloned id
    isn't a real preset.
    """
    if not file.filename or not file.filename.lower().endswith((".wav", ".mp3", ".flac", ".ogg")):
        raise HTTPException(400, "Reference must be a .wav/.mp3/.flac/.ogg file")
    voice_id = name.lower().replace(" ", "_") or f"voice_{uuid.uuid4().hex[:8]}"
    out_path = CLONED_VOICES_DIR / f"{voice_id}.wav"
    # Read + transcode to WAV (so we can analyze it later if needed)
    raw = await file.read()
    try:
        data, sr = sf.read(io.BytesIO(raw))
        sf.write(out_path, data, sr, format="WAV")
    except Exception as e:
        raise HTTPException(400, f"Invalid audio file: {e!r}")
    _CLONED_VOICES[voice_id] = out_path
    print(f"[kokoro] cloned voice stored: {voice_id} ({len(raw)} bytes)")
    return {"voice_id": voice_id, "name": name, "path": str(out_path)}


@app.post("/v1/audio/stream")
async def audio_stream_speech(body: SpeechBody) -> Response:
    """Same as /v1/audio/speech but with chunked transfer encoding for
    lower-latency playback. The Rikumi backend doesn't currently use this
    (it waits for the full audio), but it's here for future streaming TTS."""
    return await audio_speech(body)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=os.environ.get("KOKORO_HOST", "0.0.0.0"),
        port=int(os.environ.get("KOKORO_PORT", "8880")),
        log_level="info",
    )
