"""Genie AI Agent endpoints: status, JSON chat, SSE streaming chat, and history."""

from __future__ import annotations

import asyncio
import json
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ChatMessage, User
from app.schemas import AgentChatRequest, AgentChatResponse
from app.security import get_current_user
from app.services.agent import active_provider_info, run_agent_turn

router = APIRouter(prefix="/api/agent", tags=["agent"])


@router.get("/status")
def agent_status():
    """Report active LLM adapter metadata (never returns API keys)."""
    return active_provider_info()


@router.post("/chat", response_model=AgentChatResponse)
def agent_chat(
    payload: AgentChatRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return run_agent_turn(
        db=db,
        user=current_user,
        message=payload.message,
        session_id=payload.session_id,
        confirmed_confirmation_id=payload.confirmed_confirmation_id,
        high_value_confirmed=payload.high_value_confirmed,
    )


@router.post("/chat/stream")
async def agent_chat_stream(
    payload: AgentChatRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    """Stream tool traces and assistant reply tokens over Server-Sent Events (SSE)."""
    result = await asyncio.to_thread(
        run_agent_turn,
        db,
        current_user,
        payload.message,
        payload.session_id,
        payload.confirmed_confirmation_id,
        payload.high_value_confirmed,
    )

    async def event_stream():
        # Emit each executed tool call first so the trace panel lights up progressively.
        for entry in result.tool_trace:
            yield f"event: tool_call\ndata: {json.dumps(entry.model_dump(mode='json'))}\n\n"
            await asyncio.sleep(0.03)

        # Stream the assistant response in clean chunks.
        words = result.reply.split(" ")
        chunk_size = 5
        for i in range(0, len(words), chunk_size):
            piece = " ".join(words[i : i + chunk_size]) + (" " if i + chunk_size < len(words) else "")
            yield f"event: delta\ndata: {json.dumps({'text': piece})}\n\n"
            await asyncio.sleep(0.015)

        yield f"event: done\ndata: {json.dumps(result.model_dump(mode='json'))}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )


@router.get("/history")
def get_history(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_id: str = Query(default="default"),
):
    rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id, ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    return [
        {
            "id": r.id,
            "role": r.role,
            "content": r.content,
            "tool_trace": r.tool_trace or [],
            "provider": r.provider,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.delete("/history")
def clear_history(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_id: str = Query(default="default"),
):
    db.query(ChatMessage).filter(
        ChatMessage.user_id == current_user.id,
        ChatMessage.session_id == session_id,
    ).delete()
    db.commit()
    return {"ok": True, "session_id": session_id}
