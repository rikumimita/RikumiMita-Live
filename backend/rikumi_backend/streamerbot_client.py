"""Streamer.bot WebSocket integration.

Same pattern as obs_client.py: connect, parse [STREAMERBOT:...] triggers from
Hermes responses, execute whitelisted actions.
"""
from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import websockets
from websockets.exceptions import ConnectionClosed

from .jsonconfig import store


SB_TRIGGER_RE = re.compile(r"\[STREAMERBOT:([^\]]+)\](.*?)(?:\[/STREAMERBOT\]|(?=\[))", re.DOTALL)


# All Streamer.bot WebSocket actions we expose. Whitelist controls enabled subset.
ALL_SB_ACTIONS: list[dict[str, Any]] = [
    {"action": "GetActions", "description": "List all configured actions in Streamer.bot", "category": "action"},
    {"action": "DoAction", "description": "Execute a named action by ID or name", "category": "action", "params": ["name", "args"]},
    {"action": "GetEvents", "description": "List recent events Streamer.bot has seen", "category": "event"},
    {"action": "SubscribeEvents", "description": "Subscribe to event broadcasts", "category": "event"},
    {"action": "UnsubscribeEvents", "description": "Unsubscribe from event broadcasts", "category": "event"},
    {"action": "GetSources", "description": "List configured sources", "category": "source"},
    {"action": "GetOutputs", "description": "List configured outputs", "category": "output"},
]


class StreamerBotClient:
    def __init__(self) -> None:
        self._ws = None
        self._task: asyncio.Task | None = None
        self._connected = False
        self._event_listeners: list = []

    def add_event_listener(self, fn) -> None:
        """Register a callback fn(event: dict) → None that's called whenever
        Streamer.bot broadcasts an event (sub, follow, donation, etc.)."""
        self._event_listeners.append(fn)

    @property
    def enabled(self) -> bool:
        return bool(store.get("streamerbot.enabled"))

    @property
    def ws_url(self) -> str:
        return store.get("streamerbot.ws_url") or "ws://streamerbot:8080"

    @property
    def whitelist(self) -> list[str]:
        return list(store.get("streamerbot.whitelist") or [])

    def list_actions(self) -> list[dict[str, Any]]:
        wl = set(self.whitelist)
        return [{**a, "enabled": a["action"] in wl} for a in ALL_SB_ACTIONS]

    async def start(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
        self._task = None
        if self._ws:
            try:
                await self._ws.close()
            except Exception:
                pass
        self._ws = None
        self._connected = False

    async def _run(self) -> None:
        while True:
            try:
                if not self.enabled:
                    await asyncio.sleep(10)
                    continue
                async with websockets.connect(
                    self.ws_url, ping_interval=10, ping_timeout=5, close_timeout=2
                ) as ws:
                    self._ws = ws
                    self._connected = True
                    print(f"[StreamerBot] connected to {self.ws_url}")
                    # Subscribe to all event broadcasts from Streamer.bot.
                    # Streamer.bot's WebSocket protocol: send a Subscribe request
                    # with the events you want to listen for. We subscribe to
                    # all events by default.
                    await ws.send(json.dumps({
                        "request": "Subscribe",
                        "id": "rikumi-subscribe",
                        "events": {
                            "Twitch": ["RewardRedemption", "Follow", "Sub", "Resub", "GiftSub", "Raid", "Donation", "HypeTrain"],
                            "YouTube": ["Sponsor", "MemberMilestones", "NewSponsor"],
                            "General": ["Custom", "Command"],
                        },
                    }))
                    async for raw in ws:
                        # Process incoming event broadcasts — call all registered
                        # event listeners with the parsed event.
                        try:
                            msg = json.loads(raw)
                            # Streamer.bot events have an "event" key with the
                            # event type + a "data" key with the payload.
                            if msg.get("event") or msg.get("type") == "Event":
                                for fn in self._event_listeners:
                                    try:
                                        fn(msg)
                                    except Exception as e:
                                        print(f"[StreamerBot] event listener error: {e!r}")
                        except json.JSONDecodeError:
                            pass
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[StreamerBot] connection error: {e!r}")
            finally:
                self._ws = None
                self._connected = False
                await asyncio.sleep(5)

    async def call(self, action: str, **params: Any) -> dict[str, Any]:
        if action not in self.whitelist:
            raise PermissionError(f"Streamer.bot action {action!r} is not on the whitelist")
        if not self._connected or self._ws is None:
            raise RuntimeError("Streamer.bot WebSocket not connected")
        req = {"request": action, "id": f"rikumi-{action}", **params}
        await self._ws.send(json.dumps(req))
        # Streamer.bot responses come back on the same socket; we don't
        # correlate by ID here (simple fire-and-forget for now). Real
        # correlation would wait for an async response.
        return {"sent": True}

    async def process_triggers(self, text: str) -> list[dict[str, Any]]:
        if not self.enabled:
            return [{"action": "<disabled>", "result": "skipped", "reason": "Streamer.bot integration disabled"}]
        results: list[dict[str, Any]] = []
        for m in SB_TRIGGER_RE.finditer(text):
            body = m.group(1).strip()
            kv: dict[str, str] = {}
            for part in body.split(","):
                if "=" not in part:
                    continue
                k, v = part.split("=", 1)
                kv[k.strip()] = v.strip()
            action = kv.pop("action", "")
            if not action:
                continue
            if action not in self.whitelist:
                results.append({"action": action, "result": "skipped", "reason": "not on whitelist"})
                continue
            try:
                await self.call(action, **kv)
                results.append({"action": action, "params": kv, "result": "ok"})
            except Exception as e:
                results.append({"action": action, "params": kv, "result": "error", "reason": str(e)})
        return results


streamerbot = StreamerBotClient()
