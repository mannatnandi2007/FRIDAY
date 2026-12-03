from __future__ import annotations

from typing import Any, Dict, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from ...core.exceptions import FridayError
from ...core.logging import logger
from ...core.security import decode_access_token, get_current_user
from ...database import get_database
from ...models.conversation import ChatRequest, VoiceSpeakRequest, VoiceTranscribeRequest
from ...services.agent_service import AgentService
from ...services.voice_service import VoiceService

router = APIRouter(prefix="/api/voice", tags=["voice"])
ws_router = APIRouter(tags=["voice-ws"])


@router.post("/transcribe")
def transcribe_voice(
    payload: VoiceTranscribeRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    return VoiceService().transcribe(payload)


@router.post("/speak")
def speak_voice(
    payload: VoiceSpeakRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    return VoiceService().synthesize(payload)


def _resolve_ws_user(token: str, db: Any) -> Optional[Dict[str, Any]]:
    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        return None
    try:
        oid = ObjectId(user_id)
    except Exception:
        return None
    return db["users"].find_one({"_id": oid})


@ws_router.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket) -> None:
    await websocket.accept()
    db: Any = None
    user: Optional[Dict[str, Any]] = None

    try:
        db = get_database()
        token = websocket.query_params.get("token")
        if token:
            user = _resolve_ws_user(token, db)
            if not user:
                await websocket.send_json(
                    {"type": "error", "message": "Invalid authentication token."}
                )
                await websocket.close(code=1008)
                return

        while True:
            frame = await websocket.receive_json()
            if not isinstance(frame, dict):
                await websocket.send_json(
                    {"type": "error", "message": "WebSocket frame must be a JSON object."}
                )
                continue

            msg_type = frame.get("type")

            if msg_type == "auth":
                auth_token = str(frame.get("token") or "").strip()
                if not auth_token:
                    await websocket.send_json(
                        {"type": "error", "message": "Authentication token required."}
                    )
                    await websocket.close(code=1008)
                    return
                user = _resolve_ws_user(auth_token, db)
                if not user:
                    await websocket.send_json(
                        {"type": "error", "message": "Invalid authentication token."}
                    )
                    await websocket.close(code=1008)
                    return
                await websocket.send_json({"type": "orb.state", "state": "idle"})
                continue

            if not user:
                await websocket.send_json(
                    {
                        "type": "error",
                        "message": "Authenticate via ?token=<jwt> or an initial auth frame.",
                    }
                )
                await websocket.close(code=1008)
                return

            if msg_type == "command.text":
                text = str(frame.get("text") or "").strip()
                if not text:
                    await websocket.send_json(
                        {"type": "error", "message": "Command text cannot be empty."}
                    )
                    continue

                await websocket.send_json({"type": "orb.state", "state": "processing"})
                req = ChatRequest(
                    message=text,
                    session_id=frame.get("session_id"),
                    language=frame.get("language"),
                    hinglish_mode=bool(frame.get("hinglish_mode", True)),
                    pin=frame.get("pin"),
                    confirm_action=frame.get("confirm_action"),
                )
                result = AgentService(db).process_message(user=user, req=req)
                await websocket.send_json(
                    {
                        "type": "transcript.delta",
                        "role": "assistant",
                        "text": result.response,
                        "final": True,
                        "session_id": result.session_id,
                        "intent": result.intent,
                        "action_status": result.action_status,
                        "confirmation_required": result.confirmation_required,
                    }
                )
                next_state = (
                    "action_required"
                    if (result.confirmation_required or result.action_required)
                    else "idle"
                )
                await websocket.send_json({"type": "orb.state", "state": next_state})
            elif msg_type == "audio.chunk":
                await websocket.send_json({"type": "orb.state", "state": "listening"})
            else:
                await websocket.send_json(
                    {"type": "error", "message": f"Unsupported message type: {msg_type}"}
                )
    except WebSocketDisconnect:
        return
    except FridayError as exc:
        logger.warning("WebSocket error: %s", exc.message)
        try:
            await websocket.send_json({"type": "error", "message": exc.message})
            await websocket.send_json({"type": "orb.state", "state": "error"})
            if exc.status_code in (401, 403, 503):
                await websocket.close(code=1008)
        except Exception:
            pass
    except Exception as exc:
        logger.error("Unexpected WebSocket error: %s", exc)
        try:
            await websocket.send_json(
                {"type": "error", "message": "Internal voice WebSocket error."}
            )
            await websocket.send_json({"type": "orb.state", "state": "error"})
            await websocket.close(code=1011)
        except Exception:
            pass

