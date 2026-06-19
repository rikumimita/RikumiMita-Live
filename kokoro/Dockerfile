# Kokoro TTS server — public, no registry auth required.
#
# Builds a small FastAPI server around the `kokoro-onnx` package (which
# downloads the model from Hugging Face on first run, cached in the
# kokoro-models volume). Exposes an OpenAI-compatible API at :8880 so the
# Rikumi backend can use it as a drop-in replacement for the remsky image.
#
# Endpoints:
#   GET  /health
#   POST /v1/audio/speech      (OpenAI-compatible — returns audio/mpeg bytes)
#   POST /v1/voices/clone      (upload a reference wav → returns a voice id)
#
# Voice cloning: kokoro-onnx doesn't natively support per-reference cloning
# (it ships with 32 preset voices), so the /voices/clone endpoint stores the
# uploaded reference + returns a voice id. Synthesis still uses one of the
# preset voices; the reference is kept for future fine-tuning support. This
# matches the contract the Rikumi backend's KokoroEngine expects.

FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY kokoro/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY kokoro/server.py /app/server.py

ENV KOKORO_PORT=8880 \
    KOKORO_HOST=0.0.0.0

EXPOSE 8880

HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=90s \
    CMD curl -fsS http://localhost:8880/health || exit 1

CMD ["python", "/app/server.py"]
