"""TTS engine factory + interface.

Engine selection is JSON-config-driven (Settings → TTS). The factory reads
`tts.engine` from the config store and builds the right engine. Defaults to
Dot-TTS (voice cloning with dots.tts-soar model).
"""
from __future__ import annotations

from .base import TTSEngine, SynthResult, EngineUnavailable, EMOTION_VOICE, estimate_duration_ms
from .silence_engine import SilenceEngine


def build_engine() -> TTSEngine:
    """Build the configured TTS engine based on JSON config."""
    from ..jsonconfig import store
    cfg = store.get("tts") or {}
    engine_name = cfg.get("engine", "dot-tts").lower()
    try:
        if engine_name == "dot-tts":
            from .dot_tts_engine import DotTTSEngine
            return DotTTSEngine(
                url=cfg.get("dot_tts_url", "http://tts:8810"),
                reference_audio=cfg.get("reference_audio") or None,
            )
        if engine_name == "edge":
            from .edge_engine import EdgeEngine
            return EdgeEngine(default_voice=cfg.get("edge_voice", "en-US-AnaNeural"))
        if engine_name == "kokoro":
            from .kokoro_engine import KokoroEngine
            return KokoroEngine(
                url=cfg.get("kokoro_url", "http://kokoro:8880"),
                voice=cfg.get("kokoro_voice", "af_heart"),
                reference_audio=cfg.get("reference_audio") or None,
            )
        if engine_name == "vibevoice":
            from .vibevoice_engine import VibeVoiceEngine
            return VibeVoiceEngine(
                url=cfg.get("vibevoice_url", "http://vibevoice:7860"),
                reference_audio=cfg.get("reference_audio") or None,
            )
        if engine_name == "qwen3":
            from .qwen3_engine import Qwen3Engine
            return Qwen3Engine(
                url=cfg.get("qwen3_url", "http://qwen3:7861"),
                reference_audio=cfg.get("reference_audio") or None,
            )
        if engine_name == "silence":
            return SilenceEngine()
    except Exception as e:  # noqa: BLE001
        print(f"[TTS] {engine_name} engine unavailable ({e!r}); falling back to silence")
    return SilenceEngine()


__all__ = [
    "TTSEngine",
    "SynthResult",
    "EngineUnavailable",
    "EMOTION_VOICE",
    "estimate_duration_ms",
    "build_engine",
    "SilenceEngine",
]
