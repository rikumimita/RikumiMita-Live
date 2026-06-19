"""WebSocket connection manager + protocol handlers.

Owns the live client set, the broadcast channel, and the chat dispatcher
(which groups incoming messages and routes them to Hermes). The autonomous
host loop calls back into this to broadcast ticks.
"""
from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

from ..config import EnvConfig
from ..hermes import agent
from ..jsonconfig import store
from ..obs_client import obs
from ..streamerbot_client import streamerbot
from ..persona import fallback_reply, fallback_event_reply
from ..chat import ChatDispatcher, parse_chat_line


@dataclass(eq=False)
class ClientState:
    ws: WebSocket
    username: str | None = None
    platform: str = "custom"


class ConnectionManager:
    def __init__(self) -> None:
        self.clients: set[ClientState] = set()
        self.currently_playing: dict[str, Any] | None = None
        # Chat dispatcher — initialized on first connect (needs the broadcast callback)
        self._dispatcher: ChatDispatcher | None = None

    @property
    def dispatcher(self) -> ChatDispatcher:
        if self._dispatcher is None:
            self._dispatcher = ChatDispatcher(on_response=self._on_chat_response)
        return self._dispatcher

    async def connect(self, ws: WebSocket) -> ClientState:
        await ws.accept()
        state = ClientState(ws=ws)
        self.clients.add(state)
        # Initial status handshake
        await self._send(state, {
            "type": "status",
            "connected": True,
            "ai_backend": store.get("llm.backend"),
            "tts_engine": store.get("tts.engine"),
            "current_emotion": "tender",
            "debug_mode": False,
            "overlay_visible": store.get("overlays.enabled"),
            "output_mode": "window",
            "queue_depth": 0,
            "streaming_mode": False,
            "memory_system": "active",
            "total_memories": 47,
            "total_skills": len(agent.load_skills()),
            "active_platforms": ["twitch", "kick", "discord"],
            "autonomous_host_enabled": store.get("autonomous.enabled"),
            "config": store.get(),
        })
        return state

    def disconnect(self, state: ClientState) -> None:
        self.clients.discard(state)

    # ── Send helpers ───────────────────────────────────────────────────────

    async def _send(self, state: ClientState, msg: dict[str, Any]) -> None:
        try:
            await state.ws.send_text(json.dumps(msg, ensure_ascii=False, default=str))
        except Exception:
            self.clients.discard(state)

    async def broadcast(self, msg: dict[str, Any]) -> None:
        dead: list[ClientState] = []
        for c in list(self.clients):
            try:
                await c.ws.send_text(json.dumps(msg, ensure_ascii=False, default=str))
            except Exception:
                dead.append(c)
        for c in dead:
            self.clients.discard(c)

    # ── Incoming message handler ───────────────────────────────────────────

    async def on_message(self, state: ClientState, raw: str) -> None:
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            return
        t = msg.get("type")
        if t == "chat":
            # Frontend chat: wrap into the canonical format and submit
            line = f"[{time.strftime('%H:%M:%S')}] [{msg.get('platform', 'custom')}] [{msg.get('username', 'You')}]: {msg.get('message', '')}"
            parsed = parse_chat_line(line)
            if parsed:
                await self.broadcast({
                    "type": "chat_incoming",
                    "timestamp": parsed.timestamp,
                    "platform": parsed.platform,
                    "username": parsed.username,
                    "text": parsed.text,
                })
                await self.dispatcher.submit(parsed)
        elif t == "streaming_event":
            await self.handle_event_from_api(
                msg.get("event_type", ""),
                msg.get("platform", "custom"),
                msg.get("username", "friend"),
                msg.get("data", {}) or {},
            )
        elif t == "tts":
            await self.broadcast({
                "type": "tts_event",
                "text": msg.get("text", ""),
                "emotion": msg.get("emotion", "happy"),
                "animation": msg.get("animation"),
                "duration_ms": _estimate_duration_ms(msg.get("text", "")),
                "status": "playing",
            })
        elif t == "set_emotion":
            await self.broadcast({"type": "emotion_change", "emotion": msg.get("emotion", "happy"), "intensity": msg.get("intensity", 0.8)})
        elif t == "set_camera":
            store.set("camera.angle", msg.get("angle", "full"))
            await self.broadcast({"type": "config_update", "config": store.get()})
        elif t == "set_free_camera":
            store.set("camera.free_camera", bool(msg.get("enabled", False)))
            await self.broadcast({"type": "config_update", "config": store.get()})
        elif t == "autonomous_host":
            enabled = bool(msg.get("enabled", False))
            store.set("autonomous.enabled", enabled)
            if enabled:
                from .app import host
                host.start()
            else:
                from .app import host
                host.stop()
            await self.broadcast({"type": "config_update", "config": store.get()})
        elif t == "overlay_update":
            # Update any overlay settings from the WS message
            partial = msg.get("config", {})
            if partial:
                store.update({"overlays": partial})
                await self.broadcast({"type": "overlay_update", "overlays": store.get("overlays")})
        elif t == "play_dance":
            await self.broadcast({"type": "play_dance", "dance": msg.get("dance")})
        elif t == "stop_dance":
            await self.broadcast({"type": "stop_dance"})
        elif t == "set_background":
            store.set("background.theme", msg.get("theme", "transparent"))
            await self.broadcast({"type": "config_update", "config": store.get()})
        elif t == "action":
            dur = max(300, int(msg.get("duration_ms", 2500)))
            asyncio.create_task(self._action_ack(state, msg.get("action", ""), dur))

    async def _action_ack(self, state: ClientState, action: str, dur: int) -> None:
        await asyncio.sleep(dur / 1000.0)
        await self._send(state, {"type": "action_complete", "action": action})

    # ── Chat response callback ─────────────────────────────────────────────

    async def _on_chat_response(self, payload: dict, group, resp) -> None:
        """Called by the ChatDispatcher when Hermes returns a response."""
        # Process OBS / Streamer.bot triggers + queries from the raw response.
        # Queries are read-only Get* actions whose results could be appended to
        # the agent's next prompt as context.
        if resp.raw:
            obs_results = await obs.process_triggers(resp.raw)
            sb_results = await streamerbot.process_triggers(resp.raw)
            obs_queries = await obs.process_queries(resp.raw)
            payload["obs_actions"] = obs_results
            payload["streamerbot_actions"] = sb_results
            if obs_queries:
                payload["obs_queries"] = obs_queries
                # Append query results to the session memory so the agent sees
                # them on its next interaction.
                import time as _t
                ts = _t.strftime("%Y-%m-%d %H:%M:%S")
                summary = f"\n### {ts} — OBS state query\n"
                for q in obs_queries:
                    if q.get("result") == "ok":
                        summary += f"- {q['action']}: {q.get('response', {})}\n"
                agent._append("memories/sessions/current_session.md", summary)
        # Emit memory + skill telemetry
        for i, m in enumerate(resp.memories_used):
            await asyncio.sleep(0.03 + i * 0.04)
            await self.broadcast({
                "type": "memory_event",
                "event": "retrieved",
                "memory_id": f"mem_{int(time.time()*1000)}_{i}",
                "summary": f"Recalled context from {m.split('/')[-1]}",
                "file_path": f"/data/hermes/{m}",
            })
        for s in resp.skills_used:
            await self.broadcast({
                "type": "skill_event",
                "event": "used",
                "skill_name": s,
                "description": f"Applied {s.replace('_', ' ')} for this reply",
            })
        # Broadcast the response
        await self.broadcast(payload)
        # Also broadcast as a tts_event so the avatar lip-syncs
        await self.broadcast({
            "type": "tts_event",
            "text": resp.text,
            "emotion": resp.emotion,
            "audio_base64": payload.get("audio_base64"),
            "animation": resp.animation,
            "duration_ms": _estimate_duration_ms(resp.text),
            "status": "playing",
        })

    # ── Streaming event handler (called from API or WS) ────────────────────

    async def handle_event_from_api(self, event_type: str, platform: str, username: str, data: dict) -> None:
        """Generate a Hermes reaction to a streaming event + update overlays +
        trigger a random motion from the configured alert list."""
        # 1) Hermes reaction
        resp = await agent.react_to_event(event_type, platform, username, data)
        # Synthesize TTS
        from ..tts import build_engine
        audio_b64 = ""
        try:
            engine = build_engine()
            tts_res = await engine.synth(resp.text, emotion=resp.emotion)
            audio_b64 = tts_res.audio_b64
        except Exception as e:
            print(f"[TTS] event synth failed: {e!r}")

        # 2) Broadcast the response
        await self.broadcast({
            "type": "streaming_event_response",
            "event_type": event_type,
            "username": username,
            "text": resp.text,
            "emotion": resp.emotion,
            "audio_base64": audio_b64,
            "animation": resp.animation,
            "duration_ms": _estimate_duration_ms(resp.text),
            "queue_position": 1,
            "memories_used": resp.memories_used,
        })

        # 3) Update overlays (show alert popup) + trigger a random motion from
        # the configured alert list for this event type.
        alert_motions = store.get(f"alerts.{event_type}") or []
        chosen_motion = alert_motions[int(time.time() * 1e6) % len(alert_motions)] if alert_motions else resp.animation
        if store.get("overlays.show_event_popups"):
            await self.broadcast({
                "type": "overlay_update",
                "overlay": "alert_popup",
                "event_type": event_type,
                "username": username,
                "motion": chosen_motion,
                "duration_ms": store.get("overlays.alert_popup_duration_ms", 4500),
            })
        # Broadcast the motion trigger so the avatar plays it
        if chosen_motion:
            await self.broadcast({
                "type": "action_trigger",
                "action": chosen_motion,
                "event_type": event_type,
            })


def _estimate_duration_ms(text: str) -> int:
    words = len([w for w in text.strip().split() if w])
    ms = int(words / 165 * 60_000)
    return max(900, min(18_000, ms))
