"""JSON-backed runtime configuration.

Every aspect of the system is configurable via the REST API (GET/POST /config)
and persisted as JSON in /data/hermes/config.json so it survives container
rebuilds. The Hermes Agent reads this same file to know which motions, overlays,
and triggers are enabled — it can change the stream's look and feel on the fly.

The config is divided into sections that mirror the user-facing settings:

  - tts:            engine selection (edge | kokoro), voice, reference audio, etc.
  - avatar:         vrm model, animation speed, idle behavior
  - camera:         angle, free mode, auto-cycle
  - overlays:       per-overlay visibility, theme (cute/goth), alert triggers
  - autonomous:     enabled, interval range, topic rotation list
  - obs:            websocket URL, password, action whitelist
  - streamerbot:    websocket URL, action whitelist
  - alerts:         per-event-type motion lists (random pick from list)

A single ConfigStore singleton holds the live config in memory; mutations are
written through to disk atomically.
"""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import threading
from pathlib import Path
from typing import Any

from .config import EnvConfig


# ── Defaults ────────────────────────────────────────────────────────────────

DEFAULT_CONFIG: dict[str, Any] = {
    "version": 9,

    # ── TTS ─────────────────────────────────────────────────────────────────
    # Default: Kokoro (voice cloning, low latency) with Rikumi's reference audio.
    # The reference audio at /assets/voices/RikumiMita-Short.wav is uploaded to
    # the Kokoro server on first use for voice cloning. To fall back to edge-tts
    # (free, neural, no GPU), change `engine` to "edge".
    "tts": {
        "engine": "dot-tts",
        "edge_voice": "en-US-AnaNeural",
        "kokoro_url": "http://kokoro:8880",
        "kokoro_voice": "af_heart",
        "kokoro_speed": 1.0,
        "dot_tts_url": "http://tts:8810",
        "reference_audio": "/assets/voices/RikumiMita-Short.wav",
        "volume": 1.0,
        "muted": False,
    },

    # ── Avatar ──────────────────────────────────────────────────────────────
    "avatar": {
        "vrm_path": "/assets/models/RikumiMita-O5-H1-N1-S1.vrm",
        "outfits_dir": "/assets/outfits",
        "current_outfit": "default",
        "animation_speed": 1.0,
        "idle_behavior_enabled": True,
        "idle_interval_min_s": 8,
        "idle_interval_max_s": 25,
        # Idle motions the system cycles through when no one is talking.
        # Only subtle motions are enabled by default — arm-raising motions
        # (hair_tuck, scratch_head, stretch) and forced blinks (blink_long)
        # are excluded because they looked unnatural per user feedback.
        # Available: breath, look_around, shift_weight, head_tilt.
        "idle_motions": [
            "breath", "look_around", "shift_weight", "head_tilt",
        ],
        # Random dance chance per idle tick (0..1). 0 = never.
        "idle_dance_chance": 0.0,
    },

    # ── Camera ──────────────────────────────────────────────────────────────
    "camera": {
        "angle": "full",          # full | upper | corner
        "free_camera": False,
        "auto_cycle": False,
        "auto_cycle_interval_s": 15,
        "zoom": 1.0,
        "pan_x": 0.0,
        "pan_y": 0.0,
    },

    # ── Overlays ────────────────────────────────────────────────────────────
    # Overlays are OFF by default so the avatar sits cleanly inside an OBS
    # scene that already has its own overlays. Each one can be toggled here
    # or via the websocket overlay_update message.
    "overlays": {
        "enabled": False,
        "theme": "off",          # off | cute | goth | cozy | neon
        "show_top_hud": False,
        "show_chat": True,        # built-in chat is useful even in OBS
        "show_corner_cam": False,
        "show_voice_indicator": False,
        "show_event_popups": False,
        "show_stream_deck": False,
        "show_controls_bar": True, # main bar — always on by default
        # When a streaming event arrives via the websocket, the overlay can
        # show an alert popup. The popup picks a motion randomly from the
        # list configured for that event type (see alerts section below).
        "alert_popup_duration_ms": 4500,
        "alert_popup_position": "center",  # center | top | bottom
    },

    # ── Background ──────────────────────────────────────────────────────────
    # Default = transparent so the avatar composites cleanly inside an OBS
    # browser source. Other themes are available.
    "background": {
        "theme": "transparent",  # transparent | bedroom | studio | goth | cozy | neon | greenscreen | custom
        "chroma_color": "#00FF00",
        "custom_url": "",
        "custom_type": "image",  # image | video
    },

    # ── Autonomous host ─────────────────────────────────────────────────────
    # When enabled, Rikumi speaks on her own every interval. The TOPICS list
    # is owned by the Hermes Agent — it picks the next topic. The backend just
    # triggers the tick and broadcasts the result.
    "autonomous": {
        "enabled": True,
        "min_interval_s": 45,
        "max_interval_s": 90,
        "first_tick_delay_s": 12,
        # Backend-side topic pool — Hermes can override with its own list.
        "topics": [
            "music", "zachary", "comfort", "goth", "thanks", "joke",
            "dance", "realness", "chat_checkin", "synth_tip",
            "loneliness", "neon_aesthetic", "outfit", "viewer_shoutout",
        ],
    },

    # ── Alerts (per-event motion triggers) ──────────────────────────────────
    # When a streaming event arrives via the websocket (or via the chat
    # message API), Rikumi plays one of the configured motions for that
    # event type, picked at random. Editable in Settings → Alerts.
    "alerts": {
        "new_subscriber": ["bounce", "yay", "wave"],
        "resubscriber": ["heart_hands", "bow"],
        "gift_sub": ["heart_hands", "yay"],
        "mass_gift_sub": ["surprise", "bounce", "yay"],
        "new_follower": ["wave", "nod"],
        "raid": ["dance", "wave", "bounce"],
        "donation": ["bow", "heart_hands"],
        "hype_train_start": ["bounce", "clap"],
        "hype_train_level_up": ["clap", "yay"],
        "channel_point_redemption": ["nod", "wink"],
        "first_chatter": ["wave", "wink"],
        "user_return": ["wave", "heart_hands"],
    },

    # ── OBS WebSocket integration ───────────────────────────────────────────
    # The Hermes Agent can read scene info + take whitelisted actions in OBS.
    "obs": {
        "enabled": False,
        "ws_url": "ws://obs:4455",
        "password": "",
        # Whitelist of OBS actions the agent is allowed to take. Queryable via
        # the API: GET /api/obs/actions returns the full list with the
        # currently-enabled subset marked.
        "whitelist": [
            "SetCurrentScene",
            "GetSceneList",
            "GetInputList",
            "SetSceneItemEnabled",
            "StartOutput",
            "StopOutput",
        ],
    },

    # ── Streamer.bot WebSocket integration ──────────────────────────────────
    "streamerbot": {
        "enabled": False,
        "ws_url": "ws://streamerbot:8080",
        "whitelist": [
            "GetActions",
            "DoAction",
            "GetEvents",
        ],
    },

    # ── LLM / Hermes ────────────────────────────────────────────────────────
    # The backend ALWAYS talks to Hermes Agent (never to the LLM provider
    # directly). Hermes Agent is the AI — it runs the agent loop (skills +
    # memory + LLM call) and exposes an OpenAI-compatible API at
    # http://hermes:8000/v1/chat/completions. Internally, Hermes Agent uses
    # Ollama as its LLM provider (running the Hermes 3 model weights).
    "llm": {
        "backend": "hermes",
        "hermes_url": "http://hermes:8000/v1",
        "hermes_model": "hermes3",
        "hermes_api_key": "rikumi-local",
        # OpenRouter / LM Studio / Ollama alternatives (used only if backend
        # is changed away from "hermes" — not recommended).
        "openrouter_api_key": "",
        "openrouter_model": "anthropic/claude-3.5-sonnet",
        "lm_studio_url": "http://localhost:1234/v1",
        "ollama_url": "http://ollama:11434",
        "ollama_model": "hermes3",
        "max_tokens": 400,
        "temperature": 0.85,
    },

    # ── Music (dance music + future music player) ───────────────────────────
    # Separate from TTS volume — controls how loud dance music + any future
    # music player output is. 0 = silent, 1 = full volume.
    "music": {
        "volume": 0.7,
        "muted": False,
    },

    # ── Dances + Motions ────────────────────────────────────────────────────
    # Enable/disable all dances or motions. When disabled, the API returns
    # empty lists and the frontend hides the dance/motion panels.
    "dances": {
        "enabled": True,
    },
    "motions": {
        "enabled": True,
    },

    # ── Message grouping (chat traffic spikes) ──────────────────────────────
    # When multiple chat messages arrive within `window_ms`, they are grouped
    # into a single TTS response that addresses the group (e.g. "Hey everyone
    # who just showed up!"). Set window_ms=0 to disable grouping.
    "chat_grouping": {
        "window_ms": 1200,
        "max_group_size": 6,
    },
}


class ConfigStore:
    """In-memory config + atomic JSON persistence. Thread-safe.

    Reads /data/hermes/config.json on first access. If the file is missing or
    corrupt, falls back to DEFAULT_CONFIG and writes it to disk. Updates are
    deep-merged with the existing config so partial updates from the API work.
    """

    def __init__(self, path: Path | None = None) -> None:
        env = EnvConfig()
        self.path = path or env.hermes_dir / "config.json"
        self._lock = threading.RLock()
        self._data: dict[str, Any] = {}
        self._listeners: list = []
        self.load()

    def load(self) -> None:
        with self._lock:
            if self.path.exists():
                try:
                    self._data = json.loads(self.path.read_text(encoding="utf-8"))
                    # Merge with defaults so new keys are present after an upgrade.
                    self._data = _deep_merge(DEFAULT_CONFIG, self._data)
                except (json.JSONDecodeError, OSError):
                    self._data = json.loads(json.dumps(DEFAULT_CONFIG))
                    self._save_locked()
            else:
                self._data = json.loads(json.dumps(DEFAULT_CONFIG))
                self._save_locked()

    def save(self) -> None:
        with self._lock:
            self._save_locked()

    def _save_locked(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self._data, indent=2, ensure_ascii=False), encoding="utf-8")
        shutil.move(str(tmp), str(self.path))

    def get(self, path: str | None = None) -> Any:
        """Get the full config, or a value at a dotted path (e.g. 'tts.engine')."""
        with self._lock:
            if path is None:
                return json.loads(json.dumps(self._data))
            cur = self._data
            for part in path.split("."):
                if not isinstance(cur, dict) or part not in cur:
                    return None
                cur = cur[part]
            return json.loads(json.dumps(cur))

    def set(self, path: str, value: Any) -> None:
        """Set a value at a dotted path. Creates intermediate dicts as needed."""
        with self._lock:
            cur = self._data
            parts = path.split(".")
            for part in parts[:-1]:
                if part not in cur or not isinstance(cur[part], dict):
                    cur[part] = {}
                cur = cur[part]
            cur[parts[-1]] = value
            self._save_locked()
        self._notify(path, value)

    def update(self, partial: dict[str, Any]) -> None:
        """Deep-merge a partial config update."""
        with self._lock:
            self._data = _deep_merge(self._data, partial)
            self._save_locked()
        self._notify(None, partial)

    # ── Change notifications (so the WS can broadcast updates) ──────────────

    def add_listener(self, fn) -> None:
        self._listeners.append(fn)

    def _notify(self, path: str | None, value: Any) -> None:
        for fn in self._listeners:
            try:
                fn(path, value)
            except Exception as e:  # noqa: BLE001
                print(f"[ConfigStore] listener error: {e!r}")


def _deep_merge(base: dict, override: dict) -> dict:
    """Recursively merge override into base. Override wins for non-dict values."""
    out = json.loads(json.dumps(base))
    for k, v in override.items():
        if k in out and isinstance(out[k], dict) and isinstance(v, dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = json.loads(json.dumps(v))
    return out


# Singleton — the entire app imports this.
store = ConfigStore()
