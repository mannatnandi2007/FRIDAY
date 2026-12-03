from __future__ import annotations

from datetime import datetime, timezone

from fastapi.testclient import TestClient

from backend.app.mcp.server import mcp_server, search_knowledge_base
from backend.app.services.gemini_service import GeminiService
from backend.tests.conftest import register_and_auth_headers


def test_knowledge_update_and_delete(client: TestClient, test_db):
    headers, _ = register_and_auth_headers(client, email="kbcrud@example.com")

    created = client.post(
        "/api/knowledge",
        headers=headers,
        json={
            "title": "Clinic Working Hours",
            "content": "Open Monday to Friday 09:00-18:00 IST.",
            "category": "Operations",
            "keywords": ["hours", "clinic"],
            "source": "Ops SOP",
        },
    )
    assert created.status_code == 201
    doc_id = created.json()["id"]

    updated = client.patch(
        f"/api/knowledge/{doc_id}",
        headers=headers,
        json={
            "title": "Updated Clinic Working Hours",
            "content": "Open Monday to Saturday 09:00-19:00 IST.",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated Clinic Working Hours"
    assert "Saturday" in updated.json()["content"]

    deleted = client.delete(f"/api/knowledge/{doc_id}", headers=headers)
    assert deleted.status_code == 204
    assert len(client.get("/api/knowledge", headers=headers).json()) == 0


def test_user_preferences_update_persists(client: TestClient):
    headers, _ = register_and_auth_headers(client, email="prefs@example.com")

    patch_resp = client.patch(
        "/api/auth/preferences",
        headers=headers,
        json={
            "preferred_language": "English",
            "hinglish_mode": False,
            "voice_profile": "nova_crisp",
            "speaking_rate": 1.15,
            "personality": "technical_direct",
            "theme": "light",
        },
    )
    assert patch_resp.status_code == 200
    data = patch_resp.json()
    assert data["preferred_language"] == "English"
    assert data["preferences"]["hinglish_mode"] is False
    assert data["preferences"]["voice_profile"] == "nova_crisp"
    assert data["preferences"]["theme"] == "light"

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["preferences"]["personality"] == "technical_direct"


def test_voice_rest_endpoints_and_websocket(client: TestClient, monkeypatch, test_db):
    headers, _ = register_and_auth_headers(client, email="voicews@example.com")
    token = headers["Authorization"].split(" ", 1)[1]

    tr = client.post(
        "/api/voice/transcribe",
        headers=headers,
        json={"transcript": "Kal subah meeting schedule karo", "language": "Hinglish"},
    )
    assert tr.status_code == 200
    assert tr.json()["transcript"] == "Kal subah meeting schedule karo"

    sp = client.post(
        "/api/voice/speak",
        headers=headers,
        json={
            "text": "Confirmed for tomorrow at 10 AM.",
            "voice_profile": "aria_neural",
            "speaking_rate": 1.0,
            "language": "English",
        },
    )
    assert sp.status_code == 200
    assert sp.json()["mode"] == "client_speech_synthesis"

    def fake_structured(self, *, prompt, schema_model, system_instruction):
        return (
            {
                "intent": "general_conversation",
                "language_detected": "English",
                "extracted_date": None,
                "extracted_start_time": None,
                "extracted_end_time": None,
                "extracted_title": None,
                "extracted_client_name": None,
                "extracted_appointment_id": None,
                "extracted_reason": None,
                "missing_fields": [],
                "confidence": 0.94,
            },
            {"token_usage": {"prompt_tokens": 20, "output_tokens": 10, "total_tokens": 30}, "estimated_cost": 0.00001},
            50.0,
        )

    def fake_text(self, *, prompt, system_instruction, temperature=0.4):
        return ("All systems nominal, standing by.", {"token_usage": {"prompt_tokens": 20, "output_tokens": 10, "total_tokens": 30}, "estimated_cost": 0.00001}, 45.0)

    monkeypatch.setattr(GeminiService, "generate_structured_json", fake_structured)
    monkeypatch.setattr(GeminiService, "generate_text", fake_text)

    # Unauthenticated WS command must reject cleanly
    with client.websocket_connect("/ws/voice") as ws_unauth:
        ws_unauth.send_json({"type": "command.text", "text": "Hello"})
        err = ws_unauth.receive_json()
        assert err["type"] == "error"

    # Authenticated WS flow via initial auth frame
    with client.websocket_connect("/ws/voice") as ws:
        ws.send_json({"type": "auth", "token": token})
        ready_state = ws.receive_json()
        assert ready_state == {"type": "orb.state", "state": "idle"}

        ws.send_json({"type": "command.text", "text": "System status check"})
        processing = ws.receive_json()
        assert processing == {"type": "orb.state", "state": "processing"}

        delta = ws.receive_json()
        assert delta["type"] == "transcript.delta"
        assert delta["final"] is True
        assert "nominal" in delta["text"]

        idle_again = ws.receive_json()
        assert idle_again == {"type": "orb.state", "state": "idle"}


def test_evolution_rejection_preserves_active_version(
    client: TestClient, monkeypatch, test_db
):
    monkeypatch.setenv("ADMIN_EMAILS", "evorej@example.com")
    headers, _ = register_and_auth_headers(client, email="evorej@example.com")
    test_db["failures"].insert_one(
        {
            "session_id": "sess-r1",
            "failure_type": "context_drift",
            "user_intent": "knowledge_query",
            "expected_result": "Cite SOP policy",
            "actual_result": "Missed context",
            "sanitized_context": {},
            "created_at": datetime.now(timezone.utc),
        }
    )

    def fake_proposal(self, *, prompt, schema_model, system_instruction):
        return (
            {
                "title": "Experimental tone shift",
                "description": "Tests alternate phrasing.",
                "failure_cluster": "context_drift",
                "system_tone": "ultra brief",
                "hinglish_normalization_hint": "Keep crisp",
                "rag_top_k": 5,
                "regression_cases": [
                    {"input": "What is SLA?", "expected_behavior": "Cite SLA"}
                ],
            },
            {"token_usage": None, "estimated_cost": None},
            80.0,
        )

    monkeypatch.setattr(GeminiService, "generate_structured_json", fake_proposal)

    client.get("/api/evolution/versions", headers=headers)
    prop = client.post("/api/evolution/analyze", headers=headers).json()

    rej = client.post(
        f"/api/evolution/proposals/{prop['id']}/reject",
        headers=headers,
        json={"operator_note": "Too terse for callers"},
    )
    assert rej.status_code == 200
    assert rej.json()["approval_status"] == "rejected"
    assert rej.json()["operator_note"] == "Too terse for callers"

    versions = client.get("/api/evolution/versions", headers=headers).json()
    active = [v["version"] for v in versions if v["active"]]
    assert active == ["v1.0.0"]


def test_mcp_server_tools_registered_and_invocable(client: TestClient, test_db):
    headers, _ = register_and_auth_headers(client, email="mcp@example.com")
    client.post(
        "/api/knowledge",
        headers=headers,
        json={
            "title": "Cancellation Notice Policy",
            "content": "Appointments can be rescheduled up to 2 hours prior.",
            "category": "Policy",
            "keywords": ["cancellation", "reschedule"],
            "source": "Booking Policy",
        },
    )

    res = search_knowledge_base(query="reschedule", top_k=2)
    assert res["found"] is True
    assert "Cancellation Notice Policy" in res["context_text"]
    assert mcp_server.name == "FRIDAY Deterministic Tools"
