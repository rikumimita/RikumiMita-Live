"""Rikumi Mita backend — FastAPI WebSocket server + Hermes Agent orchestration.

This is the real backend the frontend talks to when a WebSocket connection
succeeds at ws://localhost:8765. It owns:
  - The WebSocket protocol (Feature 6 message shapes — see frontend/lib/types.ts).
  - Hermes Agent orchestration: skill lookup → memory retrieval → LLM call →
    TTS trigger parsing → autonomous host heartbeat.
  - TTS synthesis via edge-tts (default) / silence (offline fallback).
  - The autonomous host loop: a background task that pushes `autonomous_tick`
    messages to keep the stream alive during chat silence.

Designed to run inside the Docker image alongside the Hermes Agent container,
with /data/hermes mounted externally so skills + memories persist across
container rebuilds.
"""
__version__ = "1.0.0"
