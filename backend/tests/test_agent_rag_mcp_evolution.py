from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.core.exceptions import GeminiServiceError, ToolExecutionError
from backend.app.mcp.tool_registry import ToolRegistry
from backend.app.services.gemini_service import GeminiService
from backend.app.services.improvement_service import ImprovementService
from backend.tests.conftest import register_and_auth_headers


def test_missing_information_and_booking_workflow(
    client: TestClient, monkeypatch, test_db
):
    monkeypatch.setenv("ADMIN_EMAILS", "agent@example.com")
    headers, _ = register_and_auth_headers(client, email="agent@example.com", pin="1234")

    # Mock Gemini structured intent + text responses across turns
    call_counter = {"n": 0}

    def fake_structured(self, *, prompt, schema_model, system_instruction):
        call_counter["n"] += 1
        current_msg = prompt.split("Current user message:")[-1]
        if "Book an appointment with Dr. Sharma" in current_msg:
            return (
                {
                    "intent": "book_appointment",
                    "language_detected": "English",
                    "extracted_date": None,
                    "extracted_start_time": None,
                    "extracted_end_time": None,
                    "extracted_title": "Appointment with Dr. Sharma",
                    "extracted_client_name": "Dr. Sharma",
                    "extracted_appointment_id": None,
                    "extracted_reason": None,
                    "missing_fields": ["appointment_date", "start_time"],
                    "confidence": 0.92,
                },
                {"token_usage": {"prompt_tokens": 50, "output_tokens": 25, "total_tokens": 75}, "estimated_cost": 0.00002},
                110.0,
            )
        if "2026-12-20 at 16:00" in current_msg:
            return (
                {
                    "intent": "book_appointment",
                    "language_detected": "English",
                    "extracted_date": "2026-12-20",
                    "extracted_start_time": "16:00",
                    "extracted_end_time": "16:30",
                    "extracted_title": "Appointment with Dr. Sharma",
                    "extracted_client_name": "Dr. Sharma",
                    "extracted_appointment_id": None,
                    "extracted_reason": None,
                    "missing_fields": [],
                    "confidence": 0.96,
                },
                {"token_usage": {"prompt_tokens": 60, "output_tokens": 28, "total_tokens": 88}, "estimated_cost": 0.00003},
                120.0,
            )
        return (
            {
                "intent": "confirm_pending_action",
                "language_detected": "English",
                "extracted_date": None,
                "extracted_start_time": None,
                "extracted_end_time": None,
                "extracted_title": None,
                "extracted_client_name": None,
                "extracted_appointment_id": None,
                "extracted_reason": None,
                "missing_fields": [],
                "confidence": 0.99,
            },
            {"token_usage": {"prompt_tokens": 40, "output_tokens": 15, "total_tokens": 55}, "estimated_cost": 0.00001},
            90.0,
        )

    def fake_text(self, *, prompt, system_instruction, temperature=0.4):
        return (
            f"FRIDAY verified reply based on: {prompt.splitlines()[-2]}",
            {"token_usage": {"prompt_tokens": 40, "output_tokens": 20, "total_tokens": 60}, "estimated_cost": 0.00002},
            95.0,
        )

    monkeypatch.setattr(GeminiService, "generate_structured_json", fake_structured)
    monkeypatch.setattr(GeminiService, "generate_text", fake_text)

    # Turn 1: Missing date/time
    r1 = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "Book an appointment with Dr. Sharma"},
    )
    assert r1.status_code == 200
    assert r1.json()["action_status"] == "missing_information"
    session_id = r1.json()["session_id"]

    # Turn 2: Provide date & time -> checks availability and asks confirmation
    r2 = client.post(
        "/api/chat",
        headers=headers,
        json={
            "session_id": session_id,
            "message": "Book Dr. Sharma on 2026-12-20 at 16:00",
        },
    )
    assert r2.status_code == 200
    assert r2.json()["confirmation_required"] is True
    assert r2.json()["action_status"] == "awaiting_confirmation"

    # Turn 3: Explicit confirmation -> persists in MongoDB and verifies
    r3 = client.post(
        "/api/chat",
        headers=headers,
        json={"session_id": session_id, "message": "Yes, confirm it."},
    )
    assert r3.status_code == 200
    assert r3.json()["action_status"] == "completed"
    assert r3.json()["data"]["confirmation_id"].startswith("APT-")
    assert test_db["appointments"].count_documents({"confirmation_id": r3.json()["data"]["confirmation_id"]}) == 1

    # Verify analytics tracks real DB calls and bookings
    ov = client.get("/api/analytics/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["total_calls"] == 3
    assert ov.json()["successful_bookings"] == 1
    assert ov.json()["total_token_usage"] > 0


def test_gemini_api_failure_logs_failure_and_escalation(
    client: TestClient, monkeypatch, test_db
):
    headers, _ = register_and_auth_headers(client, email="gemfail@example.com")

    def boom(self, **_kwargs):
        raise GeminiServiceError("Simulated Gemini 503 outage")

    monkeypatch.setattr(GeminiService, "generate_structured_json", boom)

    resp = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "Hello FRIDAY"},
    )
    assert resp.status_code == 503
    assert resp.json()["error"] == "GEMINI_UNAVAILABLE"
    assert test_db["failures"].count_documents({"failure_type": "gemini_api_failure"}) == 1
    assert test_db["escalations"].count_documents({"status": "open"}) == 1


def test_tool_execution_failure_and_logging(test_db):
    registry = ToolRegistry(test_db)
    with pytest.raises(ToolExecutionError):
        registry.execute(
            tool_name="nonexistent_unapproved_tool",
            arguments={},
            session_id="sess-err",
        )

    # Validation error inside approved tool logs failed event
    with pytest.raises(Exception):
        registry.execute(
            tool_name="check_appointment_availability",
            arguments={"appointment_date": "invalid-date"},
            session_id="sess-err",
        )
    assert test_db["tool_events"].count_documents({"execution_status": "failed"}) == 1


def test_human_escalation_and_knowledge_rag(client: TestClient, test_db):
    headers, _ = register_and_auth_headers(client, email="esc@example.com")

    # Knowledge Base CRUD + search
    kb_add = client.post(
        "/api/knowledge",
        headers=headers,
        json={
            "title": "Enterprise Net-30 Billing Policy",
            "content": "Standard enterprise contracts include 99.9% SLA and Net-30 invoicing.",
            "category": "Billing",
            "keywords": ["billing", "sla", "net-30"],
            "source": "Finance SOP v2",
        },
    )
    assert kb_add.status_code == 201

    kb_search = client.get("/api/knowledge?q=Net-30", headers=headers)
    assert kb_search.status_code == 200
    assert len(kb_search.json()) == 1

    # Human Escalation create + review
    esc = client.post(
        "/api/escalations",
        headers=headers,
        json={
            "session_id": "sess-esc-1",
            "reason": "Caller requested custom Net-60 billing terms",
            "conversation_summary": "User requested SLA exception beyond policy.",
            "priority": "high",
        },
    )
    assert esc.status_code == 201
    esc_id = esc.json()["id"]

    rev = client.post(f"/api/escalations/{esc_id}/review", headers=headers)
    assert rev.status_code == 200
    assert rev.json()["status"] == "reviewed"


def test_evolution_proposal_validation_approval_and_rollback(
    client: TestClient, monkeypatch, test_db
):
    monkeypatch.setenv("ADMIN_EMAILS", "evo@example.com")
    headers, _ = register_and_auth_headers(client, email="evo@example.com")

    # Seed a failure record
    test_db["failures"].insert_one(
        {
            "session_id": "sess-f1",
            "failure_type": "slot_ambiguity",
            "user_intent": "book_appointment",
            "expected_result": "Normalized 17:00 slot",
            "actual_result": "Ambiguous Hinglish evening time",
            "sanitized_context": {"note": "paanch baje"},
            "created_at": __import__("datetime").datetime.now(
                __import__("datetime").timezone.utc
            ),
        }
    )

    def fake_proposal(self, *, prompt, schema_model, system_instruction):
        return (
            {
                "title": "Clarify Hinglish evening time normalization",
                "description": "Adds hint for 'paanch baje' -> 17:00 resolution.",
                "failure_cluster": "slot_ambiguity",
                "system_tone": "calm, concise, Hinglish-aware assistant",
                "hinglish_normalization_hint": "Map 'paanch baje' in afternoon context to 17:00.",
                "rag_top_k": 4,
                "regression_cases": [
                    {
                        "input": "Kal paanch baje meeting book kar do",
                        "expected_behavior": "Resolve 17:00 and request confirmation",
                    }
                ],
            },
            {"token_usage": None, "estimated_cost": None},
            100.0,
        )

    monkeypatch.setattr(GeminiService, "generate_structured_json", fake_proposal)

    # Ensure baseline v1.0.0 exists before analysis
    versions_before = client.get("/api/evolution/versions", headers=headers)
    assert versions_before.status_code == 200
    assert versions_before.json()[0]["version"] == "v1.0.0"

    # Generate proposal -> must stay pending until explicit human approval
    analyzed = client.post("/api/evolution/analyze", headers=headers)
    assert analyzed.status_code == 201
    prop = analyzed.json()
    assert prop["validation_status"] == "passed"
    assert prop["approval_status"] == "pending"

    # Regression test validation rejects unsafe config disabling confirmation
    imp_svc = ImprovementService(test_db)
    status_bad, _tests = imp_svc.run_regression_validation(
        {"require_confirmation_for_mutations": False, "rag_top_k": 4},
        [{"input": "Book", "expected_behavior": "Confirm"}],
    )
    assert status_bad == "failed"

    # Human approves proposal -> activates v1.0.1
    approved = client.post(
        f"/api/evolution/proposals/{prop['id']}/approve",
        headers=headers,
        json={"operator_note": "Verified in staging"},
    )
    assert approved.status_code == 200
    assert approved.json()["approval_status"] == "approved"

    versions_after = client.get("/api/evolution/versions", headers=headers).json()
    active_versions = [v["version"] for v in versions_after if v["active"]]
    assert active_versions == [prop["version"]]

    # Rollback to v1.0.0
    rolled = client.post(
        "/api/evolution/rollback",
        headers=headers,
        json={"version": "v1.0.0"},
    )
    assert rolled.status_code == 200
    assert rolled.json()["version"] == "v1.0.0"
    assert rolled.json()["active"] is True


def test_agent_reschedule_and_cancel_workflows_with_pin(
    client: TestClient, monkeypatch, test_db
):
    headers, _ = register_and_auth_headers(
        client, email="pinflow@example.com", pin="7788"
    )
    created = client.post(
        "/api/appointments",
        headers=headers,
        json={
            "title": "Dr. Rao Checkup",
            "appointment_date": "2026-12-22",
            "start_time": "10:00",
            "end_time": "10:30",
            "confirmed": True,
        },
    ).json()

    def fake_structured(self, *, prompt, schema_model, system_instruction):
        msg = prompt.split("Current user message:")[-1]
        if "Move my appointment" in msg:
            return (
                {
                    "intent": "reschedule_appointment",
                    "language_detected": "English",
                    "extracted_date": "2026-12-23",
                    "extracted_start_time": "17:00",
                    "extracted_end_time": "17:30",
                    "extracted_title": "Dr. Rao Checkup",
                    "extracted_client_name": "Dr. Rao",
                    "extracted_appointment_id": created["confirmation_id"],
                    "extracted_reason": None,
                    "missing_fields": [],
                    "confidence": 0.95,
                },
                {"token_usage": None, "estimated_cost": None},
                80.0,
            )
        if "Cancel my appointment" in msg:
            return (
                {
                    "intent": "cancel_appointment",
                    "language_detected": "English",
                    "extracted_date": "2026-12-23",
                    "extracted_start_time": None,
                    "extracted_end_time": None,
                    "extracted_title": "Dr. Rao Checkup",
                    "extracted_client_name": None,
                    "extracted_appointment_id": created["confirmation_id"],
                    "extracted_reason": "User cancelled via chat",
                    "missing_fields": [],
                    "confidence": 0.95,
                },
                {"token_usage": None, "estimated_cost": None},
                80.0,
            )
        return (
            {
                "intent": "confirm_pending_action",
                "language_detected": "English",
                "extracted_date": None,
                "extracted_start_time": None,
                "extracted_end_time": None,
                "extracted_title": None,
                "extracted_client_name": None,
                "extracted_appointment_id": None,
                "extracted_reason": None,
                "missing_fields": [],
                "confidence": 0.98,
            },
            {"token_usage": None, "estimated_cost": None},
            70.0,
        )

    def fake_text(self, *, prompt, system_instruction, temperature=0.4):
        return ("Verified response.", {"token_usage": None, "estimated_cost": None}, 60.0)

    monkeypatch.setattr(GeminiService, "generate_structured_json", fake_structured)
    monkeypatch.setattr(GeminiService, "generate_text", fake_text)

    # Workflow B: Reschedule -> awaits confirmation & PIN
    r_resched = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "Move my appointment to 2026-12-23 at 17:00"},
    )
    assert r_resched.status_code == 200
    assert r_resched.json()["confirmation_required"] is True
    sess = r_resched.json()["session_id"]

    # Confirm with wrong PIN -> blocked
    r_wrong = client.post(
        "/api/chat",
        headers=headers,
        json={"session_id": sess, "message": "Yes confirm 0000"},
    )
    assert r_wrong.status_code == 200
    assert r_wrong.json()["action_status"] == "authentication_failed"

    # Confirm with valid PIN -> completed
    r_ok = client.post(
        "/api/chat",
        headers=headers,
        json={"session_id": sess, "message": "Confirm with 7788"},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["action_status"] == "completed"
    assert r_ok.json()["data"]["appointment"]["status"] == "rescheduled"

    # Workflow C: Cancel -> confirm with PIN
    r_cancel = client.post(
        "/api/chat",
        headers=headers,
        json={"session_id": sess, "message": "Cancel my appointment on 2026-12-23"},
    )
    assert r_cancel.json()["confirmation_required"] is True

    r_cancel_ok = client.post(
        "/api/chat",
        headers=headers,
        json={"session_id": sess, "message": "Yes cancel 7788"},
    )
    assert r_cancel_ok.json()["action_status"] == "completed"
    assert r_cancel_ok.json()["data"]["appointment"]["status"] == "cancelled"

