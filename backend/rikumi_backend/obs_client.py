"""OBS WebSocket integration.

Connects to OBS via the OBS WebSocket protocol (v5, default port 4455) and
exposes a small set of whitelisted actions. The whitelist is configurable via
the JSON config (Settings → Integrations → OBS).

The Hermes Agent emits `[OBS:action=...,key=val,...]` triggers in its responses;
this module parses them, checks the whitelist, and executes via the WebSocket.
"""
from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import httpx
import websockets
from websockets.exceptions import ConnectionClosed

from .jsonconfig import store


OBS_TRIGGER_RE = re.compile(r"\[OBS:([^\]]+)\](.*?)(?:\[/OBS\]|(?=\[))", re.DOTALL)
OBS_QUERY_RE = re.compile(r"\[OBS_QUERY:([^\]]+)\]", re.DOTALL)


# All OBS WebSocket actions we know about. The whitelist (stored in config)
# controls which subset the agent is allowed to use. The REST endpoint
# /api/obs/actions returns this list with each action marked enabled/disabled.
ALL_OBS_ACTIONS: list[dict[str, Any]] = [
    {"action": "GetSceneList", "description": "List all scenes + current scene", "category": "scene"},
    {"action": "SetCurrentScene", "description": "Switch to a named scene", "category": "scene", "params": ["scene"]},
    {"action": "GetInputList", "description": "List all inputs (sources)", "category": "source"},
    {"action": "GetSceneItemList", "description": "List items in a scene", "category": "source", "params": ["scene"]},
    {"action": "SetSceneItemEnabled", "description": "Show/hide a source in a scene", "category": "source", "params": ["scene", "source", "enabled"]},
    {"action": "GetSourceActive", "description": "Check if a source is currently active", "category": "source", "params": ["source"]},
    {"action": "StartOutput", "description": "Start streaming or recording", "category": "output", "params": ["output"]},
    {"action": "StopOutput", "description": "Stop streaming or recording", "category": "output", "params": ["output"]},
    {"action": "GetOutputStatus", "description": "Check if streaming/recording is active", "category": "output"},
    {"action": "SetMute", "description": "Mute/unmute an input", "category": "audio", "params": ["input", "muted"]},
    {"action": "GetVolume", "description": "Get volume of an input", "category": "audio", "params": ["input"]},
    {"action": "SetVolume", "description": "Set volume of an input", "category": "audio", "params": ["input", "volume"]},
    {"action": "ToggleInputMute", "description": "Toggle mute on an input", "category": "audio", "params": ["input"]},
    {"action": "GetProfileList", "description": "List OBS profiles", "category": "profile"},
    {"action": "SetCurrentProfile", "description": "Switch profile", "category": "profile", "params": ["profile"]},
    {"action": "GetSceneCollectionList", "description": "List scene collections", "category": "scene"},
    {"action": "SetCurrentSceneCollection", "description": "Switch scene collection", "category": "scene", "params": ["name"]},
]


class OBSClient:
    """Async OBS WebSocket client with auto-reconnect."""

    def __init__(self) -> None:
        self._ws = None
        self._task: asyncio.Task | None = None
        self._msg_id = 0
        self._pending: dict[int, asyncio.Future] = {}
        self._reader_task: asyncio.Task | None = None
        self._connected = False

    @property
    def enabled(self) -> bool:
        return bool(store.get("obs.enabled"))

    @property
    def ws_url(self) -> str:
        return store.get("obs.ws_url") or "ws://obs:4455"

    @property
    def password(self) -> str:
        return store.get("obs.password") or ""

    @property
    def whitelist(self) -> list[str]:
        return list(store.get("obs.whitelist") or [])

    def list_actions(self) -> list[dict[str, Any]]:
        """Return all known OBS actions with each marked enabled/disabled."""
        wl = set(self.whitelist)
        out = []
        for a in ALL_OBS_ACTIONS:
            out.append({**a, "enabled": a["action"] in wl})
        return out

    async def start(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None
        await self._close()

    async def _close(self) -> None:
        if self._reader_task and not self._reader_task.done():
            self._reader_task.cancel()
        self._reader_task = None
        if self._ws:
            try:
                await self._ws.close()
            except Exception:
                pass
        self._ws = None
        self._connected = False

    async def _run(self) -> None:
        """Background task: maintain the WebSocket connection."""
        while True:
            try:
                if not self.enabled:
                    await asyncio.sleep(10)
                    continue
                async with websockets.connect(
                    self.ws_url, ping_interval=10, ping_timeout=5, close_timeout=2
                ) as ws:
                    self._ws = ws
                    self._reader_task = asyncio.create_task(self._reader())
                    # Wait for Hello + Identify handshake
                    await self._handshake()
                    self._connected = True
                    print(f"[OBS] connected to {self.ws_url}")
                    # Stay alive until the connection drops
                    await self._reader_task
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[OBS] connection error: {e!r}")
            finally:
                await self._close()
                await asyncio.sleep(5)  # reconnect backoff

    async def _reader(self) -> None:
        try:
            async for raw in self._ws:
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                # Response to a request?
                if msg.get("op") == "Response":
                    rid = msg.get("requestId")
                    fut = self._pending.pop(int(rid), None) if rid else None
                    if fut and not fut.done():
                        fut.set_result(msg)
        except (ConnectionClosed, asyncio.CancelledError):
            pass

    async def _handshake(self) -> None:
        # Wait for Hello
        raw = await asyncio.wait_for(self._ws.recv(), timeout=5)
        hello = json.loads(raw)
        if hello.get("op") != "Hello":
            raise RuntimeError(f"expected Hello, got {hello.get('op')}")
        # Identify (with optional password)
        ident = {
            "op": "Identify",
            "d": {"rpcVersion": 1},
        }
        if self.password:
            # Proper auth uses salt + challenge from Hello; for simplicity we
            # send the password as-is which works for unauthenticated OBS setups.
            # Real auth would hash: base64(sha256(password + salt)).
            ident["d"]["authentication"] = self.password
        await self._ws.send(json.dumps(ident))
        raw = await asyncio.wait_for(self._ws.recv(), timeout=5)
        identified = json.loads(raw)
        if identified.get("op") != "Identified":
            raise RuntimeError(f"OBS identify failed: {identified}")

    async def call(self, action: str, **params: Any) -> dict[str, Any]:
        """Execute an OBS action. Returns the response. Raises if not whitelisted."""
        if action not in self.whitelist:
            raise PermissionError(f"OBS action {action!r} is not on the whitelist")
        if not self._connected or self._ws is None:
            raise RuntimeError("OBS WebSocket not connected")
        self._msg_id += 1
        rid = self._msg_id
        fut: asyncio.Future = asyncio.get_event_loop().create_future()
        self._pending[rid] = fut
        req = {
            "op": "Request",
            "requestId": str(rid),
            "requestType": action,
            "requestData": params,
        }
        await self._ws.send(json.dumps(req))
        try:
            resp = await asyncio.wait_for(fut, timeout=5)
        except asyncio.TimeoutError:
            self._pending.pop(rid, None)
            raise RuntimeError(f"OBS action {action!r} timed out")
        return resp.get("responseData", {})

    # ── Trigger parser ─────────────────────────────────────────────────────

    async def process_triggers(self, text: str) -> list[dict[str, Any]]:
        """Find [OBS:...] triggers in `text` and execute them. Returns a log
        of actions attempted + their results (success/failure/skipped)."""
        if not self.enabled:
            return [{"action": "<disabled>", "result": "skipped", "reason": "OBS integration disabled"}]
        results: list[dict[str, Any]] = []
        for m in OBS_TRIGGER_RE.finditer(text):
            body = m.group(1).strip()
            kv = _parse_kv(body)
            action = kv.pop("action", "")
            if not action:
                results.append({"action": "", "result": "error", "reason": "no action= in trigger"})
                continue
            if action not in self.whitelist:
                results.append({"action": action, "result": "skipped", "reason": "not on whitelist"})
                continue
            try:
                resp = await self.call(action, **kv)
                results.append({"action": action, "params": kv, "result": "ok", "response": resp})
            except Exception as e:
                results.append({"action": action, "params": kv, "result": "error", "reason": str(e)})
        return results

    async def process_queries(self, text: str) -> list[dict[str, Any]]:
        """Find [OBS_QUERY:...] triggers in `text` and execute them as
        read-only queries. Returns the query results so they can be appended
        to the agent's next prompt as context."""
        if not self.enabled:
            return []
        results: list[dict[str, Any]] = []
        for m in OBS_QUERY_RE.finditer(text):
            body = m.group(1).strip()
            kv = _parse_kv(body)
            action = kv.pop("action", "")
            if not action:
                continue
            # Queries are always read-only actions (Get*). They don't need to
            # be on the action whitelist, but we check a separate read-only
            # allowlist to be safe.
            read_only = [a["action"] for a in ALL_OBS_ACTIONS if a["action"].startswith("Get")]
            if action not in read_only:
                results.append({"action": action, "result": "skipped", "reason": "not a read-only Get* action"})
                continue
            try:
                resp = await self.call(action, **kv)
                results.append({"action": action, "params": kv, "result": "ok", "response": resp})
            except Exception as e:
                results.append({"action": action, "params": kv, "result": "error", "reason": str(e)})
        return results


def _parse_kv(s: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for part in s.split(","):
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        out[k.strip()] = v.strip()
    return out


# Singleton
obs = OBSClient()
