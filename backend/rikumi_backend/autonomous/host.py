"""Autonomous host loop — pushes `autonomous_tick` messages on a regular interval.

Intervals + topics are JSON-config-driven. The Hermes Agent owns the topic
selection (per the user spec) — this loop just triggers the tick and broadcasts
the result.
"""
from __future__ import annotations

import asyncio
import random
import time
from typing import TYPE_CHECKING

from ..jsonconfig import store
from ..hermes import agent

if TYPE_CHECKING:
    from ..api.ws import ConnectionManager


class AutonomousHost:
    def __init__(self, manager: "ConnectionManager") -> None:
        self.manager = manager
        self.task: asyncio.Task | None = None
        self.enabled = bool(store.get("autonomous.enabled"))
        self.last_topic: str | None = None
        self.last_tick_ts: float = 0.0

    def start(self) -> None:
        if self.task is None or self.task.done():
            self.task = asyncio.create_task(self._run())

    def stop(self) -> None:
        if self.task and not self.task.done():
            self.task.cancel()
        self.task = None

    def set_enabled(self, enabled: bool) -> None:
        self.enabled = enabled
        if enabled:
            self.start()
        else:
            self.stop()

    async def _run(self) -> None:
        # Initial delay
        first_delay = float(store.get("autonomous.first_tick_delay_s", 12))
        await asyncio.sleep(first_delay)
        while True:
            try:
                if not self.enabled:
                    await asyncio.sleep(15.0)
                    continue
                if self.manager.currently_playing:
                    await asyncio.sleep(8.0)
                    continue
                # Generate a line via Hermes (with fallback if LLM is down)
                resp = await agent.autonomous_tick(self.last_topic)
                self.last_topic = resp.topic
                self.last_tick_ts = time.time()

                # Synthesize TTS
                from ..tts import build_engine
                audio_b64 = ""
                try:
                    engine = build_engine()
                    tts_res = await engine.synth(resp.text, emotion=resp.emotion)
                    audio_b64 = tts_res.audio_b64
                except Exception as e:
                    print(f"[AutonomousHost] TTS error: {e!r}")

                # Broadcast to all clients
                await self.manager.broadcast({
                    "type": "autonomous_tick",
                    "text": resp.text,
                    "emotion": resp.emotion,
                    "animation": resp.animation,
                    "topic": resp.topic,
                    "audio_base64": audio_b64,
                    "duration_ms": _estimate_duration_ms(resp.text),
                })

                # Schedule the next tick using the configured interval range
                min_s = float(store.get("autonomous.min_interval_s", 45))
                max_s = float(store.get("autonomous.max_interval_s", 90))
                await asyncio.sleep(random.uniform(min_s, max_s))
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[AutonomousHost] error: {e!r}")
                await asyncio.sleep(20.0)


def _estimate_duration_ms(text: str) -> int:
    words = len([w for w in text.strip().split() if w])
    ms = int(words / 165 * 60_000)
    return max(900, min(18_000, ms))
