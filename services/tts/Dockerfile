# Dot-TTS — voice cloning TTS server.
#
# Uses the dots.tts-soar model (rednote-hilab) for high-quality voice cloning
# from a reference audio file. Exposes an OpenAI-compatible API.
#
# Endpoints:
#   GET  /health
#   POST /v1/voices/clone    — upload reference audio → returns voice id
#   POST /v1/audio/speech    — OpenAI-compatible TTS (returns audio bytes)
#   GET  /v1/voices          — list available voices
#   GET  /v1/models          — OpenAI-compatible models list

FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY server.py /app/server.py

ENV DOT_TTS_PORT=8810 \
    DOT_TTS_HOST=0.0.0.0

EXPOSE 8810

HEALTHCHECK --interval=30s --timeout=10s --retries=5 --start-period=120s \
    CMD curl -fsS http://localhost:8810/health || exit 1

CMD ["python", "/app/server.py"]
