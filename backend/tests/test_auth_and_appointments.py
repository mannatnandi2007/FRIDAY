from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app.database import set_database_override
from backend.app.main import app
from backend.tests.conftest import register_and_auth_headers


def test_register_and_login(client: TestClient):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Nair",
            "email": "priya@example.com",
            "phone": "+91 98201 11111",
            "password": "Password123!",
            "pin": "5678",
            "preferred_language": "English",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert token

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "priya@example.com"

    login = client.post(
        "/api/auth/login",
        json={"email": "priya@example.com", "password": "Password123!"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["name"] == "Priya Nair"


def test_authentication_failures(client: TestClient):
    # Missing token
    no_auth = client.get("/api/appointments")
    assert no_auth.status_code == 401

    # Invalid token
    bad_token = client.get(
        "/api/appointments",
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert bad_token.status_code == 401

    # Wrong password
    register_and_auth_headers(client, email="user1@example.com")
    wrong_pw = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401


def test_appointment_creation_and_duplicate_prevention(client: TestClient):
    headers, _ = register_and_auth_headers(client, email="booker@example.com")

    created = client.post(
        "/api/appointments",
        headers=headers,
        json={
            "title": "Consultation with Dr. Sharma",
            "description": "Routine follow-up",
            "appointment_date": "2026-12-10",
            "start_time": "16:00",
            "end_time": "16:30",
            "channel": "Video Bridge",
            "client_name": "Dr. Sharma",
            "confirmed": True,
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["confirmation_id"].startswith("APT-")
    assert body["status"] == "confirmed"

    # Attempt duplicate booking on same slot
    duplicate = client.post(
        "/api/appointments",
        headers=headers,
        json={
            "title": "Overlapping Sync",
            "appointment_date": "2026-12-10",
            "start_time": "16:00",
            "end_time": "16:30",
            "confirmed": True,
        },
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"] == "DUPLICATE_BOOKING"


def test_appointment_rescheduling_and_cancellation(client: TestClient):
    headers, _ = register_and_auth_headers(
        client, email="ops@example.com", pin="2468"
    )
    created = client.post(
        "/api/appointments",
        headers=headers,
        json={
            "title": "Architecture Sync",
            "appointment_date": "2026-12-11",
            "start_time": "10:00",
            "end_time": "10:30",
            "confirmed": True,
        },
    )
    apt_id = created.json()["id"]

    # Wrong PIN rejected
    bad_pin = client.patch(
        f"/api/appointments/{apt_id}",
        headers=headers,
        json={
            "appointment_date": "2026-12-12",
            "start_time": "17:00",
            "end_time": "17:30",
            "pin": "9999",
            "confirmed": True,
        },
    )
    assert bad_pin.status_code == 401

    # Valid PIN reschedule succeeds and persists
    resched = client.patch(
        f"/api/appointments/{apt_id}",
        headers=headers,
        json={
            "appointment_date": "2026-12-12",
            "start_time": "17:00",
            "end_time": "17:30",
            "pin": "2468",
            "confirmed": True,
        },
    )
    assert resched.status_code == 200
    assert resched.json()["status"] == "rescheduled"
    assert resched.json()["start_time"] == "17:00"

    # Cancel with valid PIN
    cancelled = client.post(
        f"/api/appointments/{apt_id}/cancel",
        headers=headers,
        json={"reason": "Client rescheduled offline", "pin": "2468", "confirmed": True},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"


def test_ownership_validation(client: TestClient):
    headers_owner, _ = register_and_auth_headers(client, email="owner@example.com")
    headers_other, _ = register_and_auth_headers(client, email="other@example.com")

    created = client.post(
        "/api/appointments",
        headers=headers_owner,
        json={
            "title": "Private Review",
            "appointment_date": "2026-12-15",
            "start_time": "11:00",
            "end_time": "11:30",
            "confirmed": True,
        },
    )
    apt_id = created.json()["id"]

    # Another user cannot read, reschedule, or cancel owner's appointment
    get_other = client.get(f"/api/appointments/{apt_id}", headers=headers_other)
    assert get_other.status_code == 403

    patch_other = client.patch(
        f"/api/appointments/{apt_id}",
        headers=headers_other,
        json={
            "appointment_date": "2026-12-16",
            "start_time": "12:00",
            "end_time": "12:30",
            "confirmed": True,
        },
    )
    assert patch_other.status_code == 403


def test_mongodb_connection_failure(monkeypatch):
    set_database_override(None)
    monkeypatch.setenv("MONGODB_URI", "")
    from backend.app.config import get_settings

    get_settings.cache_clear()
    with TestClient(app) as tc:
        health = tc.get("/api/health")
        assert health.status_code == 200
        assert health.json()["database"]["configured"] is False

        resp = tc.post(
            "/api/auth/login",
            json={"email": "x@example.com", "password": "secret"},
        )
        assert resp.status_code == 503
        assert resp.json()["error"] == "DATABASE_NOT_CONFIGURED"
    get_settings.cache_clear()


def test_concurrent_booking_prevention(client: TestClient):
    from concurrent.futures import ThreadPoolExecutor

    headers_a, _ = register_and_auth_headers(client, email="conc_a@example.com")
    headers_b, _ = register_and_auth_headers(client, email="conc_b@example.com")

    def book_slot(hdrs):
        return client.post(
            "/api/appointments",
            headers=hdrs,
            json={
                "title": "Concurrent Slot Test",
                "appointment_date": "2026-12-20",
                "start_time": "10:00",
                "end_time": "10:30",
                "confirmed": True,
            },
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(book_slot, headers_a)
        f2 = pool.submit(book_slot, headers_b)
        statuses = sorted([f1.result().status_code, f2.result().status_code])

    assert statuses == [201, 409]


def test_conversations_route_and_mcp_auth_context(client: TestClient, test_db):
    from backend.app.core.exceptions import AuthorizationError
    from backend.app.mcp.tool_registry import ToolRegistry

    headers, user_id = register_and_auth_headers(client, email="conv_route@example.com")

    list_resp = client.get("/api/conversations", headers=headers)
    assert list_resp.status_code == 200
    assert list_resp.json()["conversations"] == []

    registry = ToolRegistry(test_db)
    try:
        registry.execute(
            tool_name="get_appointments",
            arguments={"user_id": "spoofed-other-user"},
            authenticated_user_id=user_id,
        )
        assert False, "Expected AuthorizationError for mismatched user_id"
    except AuthorizationError:
        pass


def test_welcome_sequence_onboarding_persistence(client: TestClient, test_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "First Time User",
            "email": "firsttime@example.com",
            "phone": "",
            "password": "Password123!",
            "pin": "1234",
            "preferred_language": "Hinglish",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["user"]["has_completed_welcome_sequence"] is False

    headers = {"Authorization": f"Bearer {reg_data['access_token']}"}
    done_resp = client.post("/api/auth/welcome-complete", headers=headers)
    assert done_resp.status_code == 200
    assert done_resp.json()["has_completed_welcome_sequence"] is True

    # Idempotent repeat call
    repeat_resp = client.post("/api/auth/welcome-complete", headers=headers)
    assert repeat_resp.status_code == 200
    assert repeat_resp.json()["has_completed_welcome_sequence"] is True

    # Returning login preserves completed status
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "firsttime@example.com", "password": "Password123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["has_completed_welcome_sequence"] is True

    # Existing legacy user record lacking field defaults to completed (True)
    test_db["users"].update_one(
        {"email": "firsttime@example.com"},
        {"$unset": {"has_completed_welcome_sequence": ""}},
    )
    me_resp = client.get("/api/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["has_completed_welcome_sequence"] is True
