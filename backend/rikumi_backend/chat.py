"""Chat message ingestion + grouping.

Accepts chat messages from any source (REST API, websocket, internal). Each
message is timestamped + parsed for platform/username. When multiple messages
arrive within `chat_grouping.window_ms` (default 1200ms), they are grouped
into a single TTS response — Rikumi addresses the group as a whole ("Hey
everyone who just showed up!") instead of replying to each individually.

The grouping logic is window-based: the first message opens a window, the
window stays open for `window_ms`, and any message that arrives before the
window closes joins the group. When the window closes (or max_group_size is
reached), the group is dispatched to the Hermes Agent.
"""
from __future__ import annotations

import asyncio
import re
import time
from dataclasses import dataclass, field
from typing import Any

from .hermes import agent
from .jsonconfig import store
from .persona import parse_tts_trigger


# Parse the canonical chat message format: [HH:MM:SS] [Platform] [Username]: msg
CHAT_MSG_RE = re.compile(
    r"^\s*\[(\d{1,2}:\d{2}:\d{2})\]\s*\[(\w+)\]\s*\[([^\]]+)\]\s*:\s*(.+)$",
    re.DOTALL,
)


@dataclass
class ChatMsg:
    timestamp: str
    platform: str
    username: str
    text: str
    received_at: float = field(default_factory=time.time)

    def format(self) -> str:
        return f"[{self.timestamp}] [{self.platform}] [{self.username}]: {self.text}"


def parse_chat_line(line: str) -> ChatMsg | None:
    """Parse a chat line in the canonical format. Returns None if unparseable."""
    m = CHAT_MSG_RE.match(line)
    if not m:
        return None
    return ChatMsg(
        timestamp=m.group(1),
        platform=m.group(2).lower(),
        username=m.group(3).strip(),
        text=m.group(4).strip(),
    )


class ChatDispatcher:
    """Groups + dispatches chat messages to Hermes."""

    def __init__(self, on_response) -> None:
        """on_response is called with (response: dict, group: list[ChatMsg])
        when a group is dispatched. The response dict is the standard
        autonomous_tick / chat_response payload to broadcast to WS clients."""
        self._on_response = on_response
        self._window_task: asyncio.Task | None = None
        self._buffer: list[ChatMsg] = []
        self._lock = asyncio.Lock()

    async def submit(self, msg: ChatMsg) -> None:
        """Add a message to the current group. Starts a new group if none open."""
        async with self._lock:
            self._buffer.append(msg)
            cfg = store.get("chat_grouping") or {}
            window_ms = int(cfg.get("window_ms", 1200))
            max_size = int(cfg.get("max_group_size", 6))
            if window_ms <= 0 or len(self._buffer) >= max_size:
                # No grouping — dispatch immediately
                await self._dispatch()
                return
            if self._window_task is None or self._window_task.done():
                # Start the window timer
                self._window_task = asyncio.create_task(self._window_expired(window_ms / 1000.0))

    async def _window_expired(self, delay: float) -> None:
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            return
        async with self._lock:
            await self._dispatch()

    async def _dispatch(self) -> None:
        """Send the buffered group to Hermes and emit the response."""
        if not self._buffer:
            return
        group = list(self._buffer)
        self._buffer.clear()
        if self._window_task and not self._window_task.done():
            self._window_task.cancel()
        self._window_task = None

        # Build the prompt for Hermes. If it's a single message, send as-is.
        # If it's a group, summarize the group so Hermes addresses everyone.
        if len(group) == 1:
            msg = group[0]
            user_prompt = msg.text
            platform = msg.platform
            username = msg.username
        else:
            # Group: list all messages + ask Hermes to address them as a group
            lines = "\n".join(m.format() for m in group)
            user_prompt = (
                f"MULTIPLE CHAT MESSAGES arrived at once (group them into one response):\n"
                f"{lines}\n\n"
                f"Address the group as a whole. Don't reply to each individually — "
                f"acknowledge what they have in common or give a unifying response."
            )
            platform = group[0].platform
            username = ", ".join(m.username for m in group[:3]) + (" and others" if len(group) > 3 else "")

        # Call Hermes
        try:
            resp = await agent.chat(user_prompt, platform=platform, username=username)
        except Exception as e:  # noqa: BLE001
            print(f"[ChatDispatcher] Hermes error: {e!r}")
            return

        # Synthesize TTS
        from .tts import build_engine
        from .config import EnvConfig
        env = EnvConfig()
        try:
            engine = build_engine()
            tts_res = await engine.synth(resp.text, emotion=resp.emotion)
            audio_b64 = tts_res.audio_b64
        except Exception as e:  # noqa: BLE001
            print(f"[ChatDispatcher] TTS error: {e!r}")
            audio_b64 = ""

        # Broadcast the response to all WS clients
        payload = {
            "type": "chat_response",
            "text": resp.text,
            "emotion": resp.emotion,
            "audio_base64": audio_b64,
            "session_id": "rikumi",
            "platform": platform,
            "username": username,
            "memories_retrieved": resp.memories_retrieved,
            "skills_used": resp.skills_used,
            "group_count": len(group),
            "group_usernames": [m.username for m in group],
        }
        await self._on_response(payload, group, resp)


# Singleton — set up by app.py at startup with the WS broadcast callback.
dispatcher: ChatDispatcher | None = None


def init_dispatcher(on_response) -> ChatDispatcher:
    global dispatcher
    dispatcher = ChatDispatcher(on_response)
    return dispatcher
