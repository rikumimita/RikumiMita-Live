# Hermes Agent — AI orchestration layer.
#
# Hermes Agent is Nous Research's self-improving agent framework. It loads
# skills + memory from /data/hermes, runs the agent loop (skill match →
# memory retrieval → LLM call → response post-processing), and exposes an
# OpenAI-compatible API at http://hermes:8000/v1/chat/completions.
#
# The LLM itself runs in a separate Ollama container (default) or any other
# OpenAI-compatible backend. Hermes Agent NEVER makes LLM calls directly —
# it always goes through its configured provider.
#
# This image builds Hermes Agent from source (Python). Nous Research publishes
# Hermes Agent as a Python package + the Hermes 3 model weights separately;
# there's no prebuilt agent server image. We bundle a small FastAPI server
# that wraps the agent loop + speaks the OpenAI chat completions protocol.

FROM python:3.11-slim AS base

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY hermes/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY hermes/server.py /app/server.py
COPY hermes/agent.py /app/agent.py

# Seed data (skills + DEFAULT_PROFILE.md) — mounted externally at runtime, but
# we copy the seed into the image so the entrypoint can populate an empty mount.
COPY data /app/data-seed

# Default env vars. Runtime values (HERMES_API_KEY, LLM_MODEL) are set via
# docker-compose's `environment:` block, which overrides these.
ENV HERMES_DATA_DIR=/data/hermes \
    HERMES_HOST=0.0.0.0 \
    HERMES_PORT=8000 \
    LLM_PROVIDER=ollama \
    LLM_BASE_URL=http://ollama:11434/v1 \
    LLM_MODEL=hermes3 \
    LLM_API_KEY=ollama

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=30s \
    CMD curl -fsS http://localhost:8000/health || exit 1

COPY hermes/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["python", "/app/server.py"]
