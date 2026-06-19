"""Dot-TTS server — voice cloning with the dots.tts-soar model.

Exposes an OpenAI-compatible API so the Rikumi frontend + backend can use it
as a drop-in TTS engine.

Endpoints:
  GET  /health
  POST /v1/voices/clone    — upload reference audio → returns voice id
  POST /v1/audio/speech    — OpenAI-compatible TTS (returns audio bytes)
  GET  /v1/voices          — list available voices
  GET  /v1/models          — OpenAI-compatible models list

Voice cloning:
  The reference audio is mounted at /data/reference/ (from ./assets/voices in
  docker-compose). On first synth call, the server auto-loads the first .wav
  file it finds there and uses it as the reference voice. No manual upload
  needed — but /v1/voices/clone is also available for dynamic voice switching.

The dots.tts-soar model is loaded on first use (cached in /data/hf).
Reference voices are stored in /data/voices.
"""
from __future__ import annotations

import io
import os
import shutil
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

app = FastAPI(title="Dot-TTS Server", version="1.0.0")

# CORS — allow the frontend (browser) to call us directly
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Config
MODEL_NAME = os.environ.get("DOT_TTS_MODEL", "rednote-hilab/dots.tts-soar")
NUM_STEPS = int(os.environ.get("DOT_TTS_NUM_STEPS", "10"))
WHISPER_MODEL = os.environ.get("DOT_TTS_WHISPER_MODEL", "base")
VOICES_DIR = Path("/data/voices")
VOICES_DIR.mkdir(parents=True, exist_ok=True)
REFERENCE_DIR = Path("/data/reference")

# Lazy-loaded model
_model = None
_processor = None
_model_loading = False


def get_model_and_processor():
    """Lazy-load the dots.tts-soar model + processor on first use."""
    global _model, _processor, _model_loading
    if _model is not None and _processor is not None:
        return _model, _processor
    if _model_loading:
        raise HTTPException(503, "Model is still loading — retry in a few seconds")
    _model_loading = True
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoProcessor

        print(f"[dot-tts] loading model {MODEL_NAME}...")
        _model = AutoModelForCausalLM.from_pretrained(
            MODEL_NAME,
            torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
            device_map="auto",
            trust_remote_code=True,
        )
        _model.eval()
        _processor = AutoProcessor.from_pretrained(MODEL_NAME, trust_remote_code=True)
        device = next(_model.parameters()).device
        print(f"[dot-tts] model loaded on {device}")
    except Exception as e:
        _model_loading = False
        raise HTTPException(500, f"Failed to load model: {e!r}")
    finally:
        _model_loading = False
    return _model, _processor


# ── Auto-load reference audio on startup ───────────────────────────────────
# The reference audio is mounted at /data/reference/ from ./assets/voices.
# We auto-copy the first .wav file to /data/voices/rikumi.wav on startup
# so it's available immediately without a manual upload.
_CLONED_VOICES: dict[str, Path] = {}

def _init_reference():
    """Auto-load reference audio from /data/reference/ into /data/voices/."""
    # First, load any existing voices from /data/voices/
    for p in VOICES_DIR.glob("*.wav"):
        _CLONED_VOICES[p.stem] = p

    # Then, check /data/reference/ for a reference audio
    if REFERENCE_DIR.exists():
        ref_files = sorted(REFERENCE_DIR.glob("*.wav"))
        if ref_files:
            ref_file = ref_files[0]
            dest = VOICES_DIR / "rikumi.wav"
            if not dest.exists():
                shutil.copy(ref_file, dest)
                print(f"[dot-tts] auto-loaded reference: {ref_file} → {dest}")
            _CLONED_VOICES["rikumi"] = dest
        else:
            print(f"[dot-tts] WARNING: no .wav files in {REFERENCE_DIR}")
    else:
        print(f"[dot-tts] WARNING: reference dir {REFERENCE_DIR} does not exist")

    print(f"[dot-tts] available voices: {list(_CLONED_VOICES.keys())}")

_init_reference()


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "model_loaded": _model is not None,
        "cloned_voices": list(_CLONED_VOICES.keys()),
        "reference_dir": str(REFERENCE_DIR),
        "reference_dir_exists": REFERENCE_DIR.exists(),
        "voices_dir": str(VOICES_DIR),
    }


@app.get("/v1/models")
async def list_models():
    return {
        "object": "list",
        "data": [{"id": "dot-tts", "object": "model", "owned_by": "dot-tts"}],
    }


@app.get("/v1/voices")
async def list_voices():
    return {"voices": [], "cloned": list(_CLONED_VOICES.keys())}


# ── Voice cloning ──────────────────────────────────────────────────────────

@app.post("/v1/voices/clone")
async def clone_voice(
    file: UploadFile = File(...),
    name: str = Form("rikumi"),
):
    """Upload a reference audio file for voice cloning."""
    if not file.filename:
        raise HTTPException(400, "No file provided")
    voice_id = name.lower().replace(" ", "_") or f"voice_{uuid.uuid4().hex[:8]}"
    out_path = VOICES_DIR / f"{voice_id}.wav"
    raw = await file.read()
    try:
        data, sr = sf.read(io.BytesIO(raw))
        sf.write(out_path, data, sr, format="WAV")
    except Exception as e:
        raise HTTPException(400, f"Invalid audio: {e!r}")
    _CLONED_VOICES[voice_id] = out_path
    print(f"[dot-tts] cloned voice stored: {voice_id} ({len(raw)} bytes)")
    return {"voice_id": voice_id, "name": name, "path": str(out_path)}


# ── TTS synthesis ──────────────────────────────────────────────────────────

class SpeechBody(BaseModel):
    model: str = "dot-tts"
    input: str
    voice: str = "rikumi"
    response_format: str = "wav"
    speed: float = 1.0


@app.post("/v1/audio/speech")
async def audio_speech(body: SpeechBody):
    """OpenAI-compatible TTS endpoint with voice cloning."""
    import torch

    t0 = time.time()
    text = body.input.strip()
    if not text:
        raise HTTPException(400, "input text is empty")

    voice = body.voice or "rikumi"

    # Find the reference audio for this voice
    ref_path = _CLONED_VOICES.get(voice)
    if not ref_path:
        # Try to auto-load from /data/reference/
        if REFERENCE_DIR.exists():
            ref_file = next(REFERENCE_DIR.glob("*.wav"), None)
            if ref_file:
                dest = VOICES_DIR / f"{voice}.wav"
                shutil.copy(ref_file, dest)
                _CLONED_VOICES[voice] = dest
                ref_path = dest
                print(f"[dot-tts] auto-loaded reference for voice '{voice}'")
        if not ref_path:
            raise HTTPException(
                400,
                f"Voice '{voice}' not found. Available: {list(_CLONED_VOICES.keys())}. "
                f"Upload via POST /v1/voices/clone, or mount reference audio at {REFERENCE_DIR}/"
            )

    if not ref_path.exists():
        raise HTTPException(500, f"Reference audio file missing: {ref_path}")

    print(f"[dot-tts] synth: voice={voice} ref={ref_path} text={text[:60]!r}")

    try:
        model, processor = get_model_and_processor()
    except HTTPException as e:
        raise e

    try:
        # Load reference audio as numpy array
        ref_audio, ref_sr = sf.read(str(ref_path))
        ref_audio = np.asarray(ref_audio, dtype=np.float32)
        if ref_audio.ndim > 1:
            ref_audio = ref_audio[:, 0]  # mono
        ref_audio = ref_audio.flatten()

        print(f"[dot-tts] reference: sr={ref_sr} samples={len(ref_audio)} duration={len(ref_audio)/ref_sr:.2f}s")

        # Process inputs with the reference audio for voice cloning
        inputs = processor(
            text=text,
            audio=ref_audio,
            sampling_rate=ref_sr,
            num_steps=NUM_STEPS,
            return_tensors="pt",
        )

        device = next(model.parameters()).device
        inputs = {k: v.to(device) if isinstance(v, torch.Tensor) else v for k, v in inputs.items()}

        with torch.no_grad():
            output = model.generate(**inputs, num_steps=NUM_STEPS)

        # Extract audio from output — dots.tts-soar returns audio in different
        # formats depending on the version. Try common keys.
        if isinstance(output, dict):
            audio_data = output.get("audio", output.get("waveform", output.get("speech", list(output.values())[0])))
        elif isinstance(output, (list, tuple)):
            audio_data = output[0]
        else:
            audio_data = output

        audio_np = np.asarray(audio_data, dtype=np.float32).flatten()
        if audio_np.ndim > 1:
            audio_np = audio_np[0]

        sr = 24000  # dots.tts-soar outputs at 24kHz

        # Apply speed adjustment
        if body.speed != 1.0 and body.speed > 0:
            try:
                import librosa
                audio_np = librosa.effects.time_stretch(audio_np, rate=body.speed)
            except ImportError:
                pass  # librosa not available, skip speed adjustment

    except Exception as e:
        import traceback
        print(f"[dot-tts] synthesis FAILED: {e!r}")
        traceback.print_exc()
        raise HTTPException(500, f"Synthesis failed: {e!r}")

    # Encode to WAV
    buf = io.BytesIO()
    sf.write(buf, audio_np, sr, format="WAV")
    audio_bytes = buf.getvalue()

    elapsed_ms = int((time.time() - t0) * 1000)
    print(f"[dot-tts] synth OK: voice={voice} elapsed={elapsed_ms}ms bytes={len(audio_bytes)}")

    return Response(content=audio_bytes, media_type="audio/wav")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=os.environ.get("DOT_TTS_HOST", "0.0.0.0"),
        port=int(os.environ.get("DOT_TTS_PORT", "8810")),
        log_level="info",
    )
