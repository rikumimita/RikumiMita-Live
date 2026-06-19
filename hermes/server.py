"""Hermes Agent HTTP server.

Exposes an OpenAI-compatible chat completions endpoint that runs the full
Hermes Agent loop (skill match → memory retrieval → LLM call via the
configured provider). The backend's `LLMClient` talks to this.

Endpoints:
  GET  /health                       — liveness probe
  GET  /v1/models                    — OpenAI-compatible models list (returns the configured model)
  POST /v1/chat/completions          — OpenAI-compatible chat completions
                                       (runs the agent loop: skills + memory + LLM)
  POST /v1/agent/chat                — agent-specific chat (returns skills/memories used + raw response)
  POST /v1/agent/event               — agent-specific streaming event reaction
  POST /v1/agent/autonomous          — agent-specific autonomous tick (returns topic + response)
  GET  /v1/skills                    — list loaded skills
  GET  /v1/memories/{platform}/{username}  — get a user's memory file
"""
from __future__ import annotations

import json
import os
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from agent import agent, AgentResponse


app = FastAPI(title="Hermes Agent", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "provider": agent.llm_provider,
        "model": agent.llm_model,
        "base_url": agent.llm_base_url,
        "skills_loaded": len(agent.load_skills()),
    }


@app.get("/v1/models")
async def list_models() -> dict:
    return {
        "object": "list",
        "data": [
            {
                "id": agent.llm_model,
                "object": "model",
                "created": int(time.time()),
                "owned_by": agent.llm_provider,
            }
        ],
    }


@app.get("/v1/skills")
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


# ── OpenAI-compatible chat completions ─────────────────────────────────────
# This endpoint accepts a standard OpenAI chat completions request. The
# `messages` array is expected to contain a single user message; we run the
# agent loop on it and return the response in OpenAI format. (The agent loop
# is what makes this "Hermes Agent" rather than a plain LLM proxy — it adds
# skills + memory + persona to the system prompt before the LLM call.)

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatCompletionBody(BaseModel):
    model: str | None = None
    messages: list[ChatMessage]
    max_tokens: int | None = None
    temperature: float | None = None
    stream: bool = False


@app.post("/v1/chat/completions")
async def chat_completions(body: ChatCompletionBody) -> dict:
    """OpenAI-compatible chat completions. Runs the Hermes Agent loop."""
    # Extract the last user message (the rest are context we'd ignore for now).
    user_msg = ""
    platform = "custom"
    username = None
    for m in reversed(body.messages):
        if m.role == "user":
            user_msg = m.content
            break
    # The backend prepends [platform | username] to the user message; extract
    # if present.
    import re
    pm = re.match(r"^\[([^|]+)\s*\|\s*([^\]]+)\]\s*(.+)$", user_msg, re.DOTALL)
    if pm:
        platform = pm.group(1).strip().lower()
        username = pm.group(2).strip()
        if username == "anonymous":
            username = None
        user_msg = pm.group(3).strip()

    resp = await agent.chat(user_msg, platform=platform, username=username)
    return {
        "id": f"chatcmpl-{int(time.time()*1000)}",
        "object": "chat.completion",
        "created": int(time.time()),
        "model": agent.llm_model,
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "content": resp.text},
                "finish_reason": "stop",
            }
        ],
        "usage": {
            "prompt_tokens": 0,
            "completion_tokens": resp.tokens,
            "total_tokens": resp.tokens,
        },
        # Hermes-specific metadata (the backend reads these for telemetry).
        "skills_used": resp.skills_used,
        "memories_used": resp.memories_used,
        "latency_ms": resp.latency_ms,
    }


# ── Agent-specific endpoints (richer than OpenAI's protocol) ───────────────

class AgentChatBody(BaseModel):
    message: str
    platform: str = "custom"
    username: str | None = None


@app.post("/v1/agent/chat")
async def agent_chat(body: AgentChatBody) -> dict:
    resp = await agent.chat(body.message, platform=body.platform, username=body.username)
    return {
        "text": resp.text,
        "skills_used": resp.skills_used,
        "memories_used": resp.memories_used,
        "latency_ms": resp.latency_ms,
        "tokens": resp.tokens,
    }


class AgentEventBody(BaseModel):
    event_type: str
    platform: str = "custom"
    username: str = "friend"
    data: dict = {}


@app.post("/v1/agent/event")
async def agent_event(body: AgentEventBody) -> dict:
    resp = await agent.react_to_event(body.event_type, body.platform, body.username, body.data)
    return {
        "text": resp.text,
        "skills_used": resp.skills_used,
        "memories_used": resp.memories_used,
        "latency_ms": resp.latency_ms,
        "tokens": resp.tokens,
    }


class AgentAutonomousBody(BaseModel):
    last_topic: str | None = None


@app.post("/v1/agent/autonomous")
async def agent_autonomous(body: AgentAutonomousBody) -> dict:
    resp, topic = await agent.autonomous_tick(body.last_topic)
    return {
        "text": resp.text,
        "topic": topic,
        "skills_used": resp.skills_used,
        "memories_used": resp.memories_used,
        "latency_ms": resp.latency_ms,
        "tokens": resp.tokens,
    }


@app.get("/v1/memories/{platform}/{username}")
async def get_memory(platform: str, username: str) -> dict:
    """Get a user's memory file contents."""
    content = agent._read(f"memories/platforms/{platform}/users/{username.lower()}.md")
    return {"platform": platform, "username": username, "content": content}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=os.environ.get("HERMES_HOST", "0.0.0.0"),
        port=int(os.environ.get("HERMES_PORT", "8000")),
        log_level="info",
    )
