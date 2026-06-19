"""Idle behavior loop — periodically triggers random idle motions to make
Rikumi feel more lifelike when no one is talking.

The motions list + interval range are JSON-config-driven. The loop picks a
random motion from the list every interval and broadcasts an `action_trigger`
message to all WS clients. The frontend's VRMAvatar then plays the procedural
animation for that motion.

Idle motions are intentionally SUBTLE — they don't break the planted-feet
constraint. They're small body-language shifts that make her feel present:
breath, look_around, shift_weight, head_tilt, blink_long, hair_tuck,
scratch_head, stretch.

A small `idle_dance_chance` (default 0.05) also fires a random MMD dance
during idle for variety.
"""
from __future__ import annotations

import asyncio
import random
import time
from typing import TYPE_CHECKING

from ..jsonconfig import store

if TYPE_CHECKING:
    from ..api.ws import ConnectionManager


class IdleBehavior:
    def __init__(self, manager: "ConnectionManager") -> None:
        self.manager = manager
        self.task: asyncio.Task | None = None
        self.enabled = bool(store.get("avatar.idle_behavior_enabled"))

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
        await asyncio.sleep(10.0)  # let the stream settle
        while True:
            try:
                if not self.enabled:
                    await asyncio.sleep(15.0)
                    continue
                # Don't fire idle motions while she's talking / dancing
                if self.manager.currently_playing:
                    await asyncio.sleep(5.0)
                    continue
                motions = store.get("avatar.idle_motions") or [
                    "breath", "look_around", "shift_weight", "head_tilt",
                    "blink_long", "hair_tuck",
                ]
                motion = random.choice(motions)
                await self.manager.broadcast({
                    "type": "action_trigger",
                    "action": motion,
                })
                # Small chance to fire a random dance during idle
                dance_chance = float(store.get("avatar.idle_dance_chance") or 0)
                if dance_chance > 0 and random.random() < dance_chance:
                    await asyncio.sleep(2.5)
                    await self.manager.broadcast({
                        "type": "play_dance",
                        "dance": "",  # empty = random
                    })
                # Schedule next idle motion
                min_s = float(store.get("avatar.idle_interval_min_s") or 8)
                max_s = float(store.get("avatar.idle_interval_max_s") or 25)
                await asyncio.sleep(random.uniform(min_s, max_s))
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[IdleBehavior] error: {e!r}")
                await asyncio.sleep(20.0)
