"""Process-level env config — only the bits needed to BOOT the backend.

Everything else (TTS engine, voice, camera, overlays, OBS, alerts, etc.) lives
in jsonconfig.py and is editable via the REST API + persisted to
/data/hermes/config.json.
"""
from __future__ import annotations

import os
from pathlib import Path


def _env(name: str, default: str) -> str:
    v = os.environ.get(name)
    return v if v is not None and v != "" else default


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name, str(default)))
    except (TypeError, ValueError):
        return default


def _env_bool(name: str, default: bool) -> bool:
    v = _env(name, "1" if default else "0").lower()
    return v in ("1", "true", "yes", "on")


class EnvConfig:
    # WebSocket / server
    host: str = _env("HOST", "0.0.0.0")
    port: int = _env_int("WS_PORT", 8765)

    # Hermes data root (externally mounted Docker volume)
    hermes_dir: Path = Path(_env("HERMES_DATA_DIR", "/data/hermes"))

    # Assets root (the bundled VRM + voice + outfits)
    assets_dir: Path = Path(_env("ASSETS_DIR", "/assets"))

    # Initial LLM backend override — the JSON config can change this at runtime.
    # Used only for the very first chat before the JSON config has been seeded.
    ai_backend_default: str = _env("AI_BACKEND_DEFAULT", "hermes")


config = EnvConfig()
