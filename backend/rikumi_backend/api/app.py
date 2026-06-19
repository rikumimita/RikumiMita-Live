"""FastAPI app — REST API + WebSocket.

REST API:
  GET  /api/health                   — liveness probe
  GET  /api/config                   — full JSON config
  POST /api/config                   — update config (deep-merge partial)
  GET  /api/config/{path}            — get a specific config value at dotted path
  POST /api/config/{path}            — set a specific config value at dotted path
  POST /api/chat                     — submit a chat message (canonical format)
                                       body: { "message": "[HH:MM:SS] [Platform] [User]: text" }
                                       returns: { "ok": true, "group_count": N }
  POST /api/tts                      — direct TTS (no LLM call)
                                       body: { "text": "...", "emotion": "happy", "animation": "wave" }
  POST /api/event                    — fire a streaming event
                                       body: { "event_type": "...", "platform": "twitch", "username": "...", "data": {...} }
  GET  /api/skills                   — list loaded Hermes skills
  GET  /api/obs/actions              — list OBS actions with whitelist state
  GET  /api/streamerbot/actions      — list Streamer.bot actions with whitelist state
  POST /api/autonomous/{enabled}     — toggle the autonomous host loop
  POST /api/outfits/swap             — swap VRM outfit (returns the new VRM path)
  GET  /api/outfits                  — list available outfits

WebSocket:
  ws://host:8765/ws                  — bidirectional JSON channel
    Client → Server: chat, set_emotion, set_camera, set_free_camera, play_dance,
                    stop_dance, autonomous_host, toggle_overlays, overlay_update,
                    streaming_event, queue_action
    Server → Client: status, chat_response, tts_event, streaming_event_response,
                     autonomous_tick, emotion_change, action_complete, memory_event,
                     skill_event, queue_status, overlay_update, config_update
"""
from __future__ import annotations

import asyncio
import json
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ..config import EnvConfig
from ..jsonconfig import store
from ..hermes import agent
from ..obs_client import obs
from ..streamerbot_client import streamerbot
from ..autonomous import AutonomousHost, IdleBehavior
from .ws import ConnectionManager


app = FastAPI(title="Rikumi Mita Backend", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Singleton state
manager = ConnectionManager()
host = AutonomousHost(manager)
idle = IdleBehavior(manager)


@app.on_event("startup")
async def _startup() -> None:
    await obs.start()
    await streamerbot.start()
    if store.get("autonomous.enabled"):
        host.start()
    if store.get("avatar.idle_behavior_enabled"):
        idle.start()


@app.on_event("shutdown")
async def _shutdown() -> None:
    host.stop()
    idle.stop()
    await obs.stop()
    await streamerbot.stop()


# ── Health ────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health() -> dict:
    return {
        "status": "ok",
        "version": "3.0.0",
        "obs_connected": obs._connected,
        "streamerbot_connected": streamerbot._connected,
        "clients": len(manager.clients),
        "autonomous_host": host.enabled,
    }


# ── Config (JSON, editable via API) ───────────────────────────────────────

@app.get("/api/config")
async def get_config() -> dict:
    return store.get()


@app.post("/api/config")
async def update_config(body: Request) -> dict:
    """Deep-merge a partial config update."""
    partial = await body.json()
    store.update(partial)
    # Broadcast the change to all WS clients
    await manager.broadcast({"type": "config_update", "config": store.get()})
    return {"ok": True, "config": store.get()}


@app.get("/api/config/{path:path}")
async def get_config_path(path: str) -> dict:
    val = store.get(path)
    if val is None:
        raise HTTPException(404, f"config path not found: {path}")
    return {"path": path, "value": val}


@app.post("/api/config/{path:path}")
async def set_config_path(path: str, body: Request) -> dict:
    val = await body.json()
    store.set(path, val)
    await manager.broadcast({"type": "config_update", "path": path, "value": val, "config": store.get()})
    return {"ok": True, "path": path, "value": val}


# ── Chat message ingestion ────────────────────────────────────────────────

class ChatBody(BaseModel):
    message: str


@app.post("/api/chat")
async def post_chat(body: ChatBody) -> dict:
    """Submit a chat message in the canonical format:
    '[HH:MM:SS] [Platform] [Username]: the user's message'.
    Returns immediately; the response is broadcast to all WS clients."""
    from ..chat import parse_chat_line, dispatcher
    msg = parse_chat_line(body.message)
    if not msg:
        raise HTTPException(400, "Invalid chat message format. Expected: '[HH:MM:SS] [Platform] [Username]: text'")
    # Broadcast the incoming message to all WS clients so the chat panel shows it
    await manager.broadcast({
        "type": "chat_incoming",
        "timestamp": msg.timestamp,
        "platform": msg.platform,
        "username": msg.username,
        "text": msg.text,
    })
    # Submit to the dispatcher (groups messages within the window)
    if dispatcher:
        await dispatcher.submit(msg)
    return {"ok": True, "received": msg.format()}


# ── Direct TTS (no LLM) ───────────────────────────────────────────────────

class DirectTtsBody(BaseModel):
    text: str
    emotion: str = "happy"
    animation: str | None = None
    priority: str = "normal"
    interrupt: bool = False


@app.post("/api/tts")
async def post_tts(body: DirectTtsBody) -> dict:
    """Trigger TTS directly without going through Hermes. Useful for alerts."""
    await manager.broadcast({
        "type": "tts_event",
        "text": body.text,
        "emotion": body.emotion,
        "animation": body.animation,
        "duration_ms": _estimate_duration_ms(body.text),
        "status": "playing",
    })
    return {"ok": True}


# ── Streaming events ──────────────────────────────────────────────────────

class EventBody(BaseModel):
    event_type: str
    platform: str = "custom"
    username: str = "friend"
    data: dict = {}


@app.post("/api/event")
async def post_event(body: EventBody) -> dict:
    """Fire a streaming event (sub, raid, donation, ...). Generates a Hermes
    reaction + broadcasts it to all WS clients + updates overlays + triggers
    a random motion from the configured alert list for this event type."""
    asyncio.create_task(manager.handle_event_from_api(body.event_type, body.platform, body.username, body.data))
    return {"ok": True}


# ── Skills ────────────────────────────────────────────────────────────────

@app.get("/api/skills")
async def list_skills() -> dict:
    skills = agent.load_skills()
    out = []
    for name, content in skills.items():
        desc = ""
        for line in content.splitlines():
            if line.lower().startswith("**description:**"):
                desc = line.split(":", 1)[1].strip()
                break
        out.append({"name": name, "description": desc})
    return {"skills": out, "total": len(out)}


# ── OBS / Streamer.bot action lists ───────────────────────────────────────

@app.get("/api/obs/actions")
async def list_obs_actions() -> dict:
    return {"actions": obs.list_actions(), "connected": obs._connected, "enabled": obs.enabled}


@app.get("/api/streamerbot/actions")
async def list_streamerbot_actions() -> dict:
    return {"actions": streamerbot.list_actions(), "connected": streamerbot._connected, "enabled": streamerbot.enabled}


# ── Autonomous host toggle ────────────────────────────────────────────────

@app.post("/api/autonomous/{enabled}")
async def set_autonomous(enabled: bool) -> dict:
    host.set_enabled(enabled)
    store.set("autonomous.enabled", enabled)
    await manager.broadcast({"type": "config_update", "config": store.get()})
    return {"autonomous_host": host.enabled}


# ── Outfits ───────────────────────────────────────────────────────────────

@app.get("/api/outfits")
async def list_outfits() -> dict:
    """List available outfits (subfolders of assets/outfits, each containing a .vrm)."""
    env = EnvConfig()
    outfits_dir = env.assets_dir / "outfits"
    out = []
    if outfits_dir.is_dir():
        for sub in sorted(outfits_dir.iterdir()):
            if sub.is_dir():
                # Look for a .vrm inside
                vrm = next(sub.glob("*.vrm"), None)
                if vrm:
                    out.append({"name": sub.name, "vrm_path": str(vrm)})
    # Also list the default model in assets/models/
    models_dir = env.assets_dir / "models"
    if models_dir.is_dir():
        for vrm in sorted(models_dir.glob("*.vrm")):
            out.append({"name": vrm.stem, "vrm_path": str(vrm)})
    return {"outfits": out, "current": store.get("avatar.current_outfit")}


class OutfitBody(BaseModel):
    outfit: str


@app.post("/api/outfits/swap")
async def swap_outfit(body: OutfitBody) -> dict:
    """Swap to a named outfit. The frontend listens for the broadcast and
    reloads the VRM from the new path."""
    store.set("avatar.current_outfit", body.outfit)
    await manager.broadcast({
        "type": "outfit_swap",
        "outfit": body.outfit,
        "vrm_path": store.get("avatar.vrm_path"),
    })
    return {"ok": True, "outfit": body.outfit}


# ── Dances + Motions ──────────────────────────────────────────────────────

@app.get("/api/dances")
async def list_dances() -> list:
    """Return a list of available dances. Empty list if disabled or none found."""
    env = EnvConfig()
    manifest_path = env.assets_dir / "vmd" / "dances" / "manifest.json"
    dances = []
    if manifest_path.exists():
        import json
        dances = json.loads(manifest_path.read_text(encoding="utf-8"))
    dances_enabled = store.get("dances.enabled")
    if dances_enabled is False:
        return []
    return dances


@app.get("/api/motions")
async def list_motions() -> list:
    """Return a list of available motions. Empty list if disabled or none found."""
    env = EnvConfig()
    manifest_path = env.assets_dir / "mmd" / "motions" / "manifest.json"
    motions = []
    if manifest_path.exists():
        import json
        motions = json.loads(manifest_path.read_text(encoding="utf-8"))
    motions_enabled = store.get("motions.enabled")
    if motions_enabled is False:
        return []
    return motions


@app.post("/api/dances/{enabled}")
async def set_dances_enabled(enabled: bool) -> dict:
    """Enable or disable all dances."""
    store.set("dances.enabled", enabled)
    await manager.broadcast({"type": "config_update", "config": store.get()})
    return {"dances_enabled": enabled}


@app.post("/api/motions/{enabled}")
async def set_motions_enabled(enabled: bool) -> dict:
    """Enable or disable all motions."""
    store.set("motions.enabled", enabled)
    await manager.broadcast({"type": "config_update", "config": store.get()})
    return {"motions_enabled": enabled}


# ── WebSocket ─────────────────────────────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    state = await manager.connect(ws)
    try:
        while True:
            raw = await ws.receive_text()
            await manager.on_message(state, raw)
    except WebSocketDisconnect:
        manager.disconnect(state)
    except Exception as e:
        print(f"[WS] error: {e!r}")
        manager.disconnect(state)


# ── Helpers ───────────────────────────────────────────────────────────────

def _estimate_duration_ms(text: str) -> int:
    words = len([w for w in text.strip().split() if w])
    ms = int(words / 165 * 60_000)
    return max(900, min(18_000, ms))
