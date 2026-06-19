# Rikumi Mita backend image.
#
# FastAPI WebSocket + REST API server that orchestrates Hermes, Kokoro TTS,
# OBS, Streamer.bot, and the autonomous host loop.

FROM python:3.11-slim AS base

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY backend/rikumi_backend /app/rikumi_backend

# Seed data (skills + memories + default profile + config.json template)
COPY data /app/data-seed
COPY backend/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENV HERMES_DATA_DIR=/data/hermes \
    ASSETS_DIR=/assets \
    HOST=0.0.0.0 \
    WS_PORT=8765

EXPOSE 8765

HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
    CMD curl -fsS http://localhost:8765/api/health || exit 1

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["python", "-m", "rikumi_backend"]
