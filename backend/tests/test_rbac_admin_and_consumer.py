from __future__ import annotations

from backend.tests.conftest import register_and_auth_headers


def test_normal_user_cannot_access_admin_analytics_or_evolution(client):
    headers, _ = register_and_auth_headers(
        client,
        name="Normal User",
        email="normaluser@example.com",
    )

    me_resp = client.get("/api/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["role"] == "user"

    # Normal users can access consumer endpoints
    assert client.get("/api/appointments", headers=headers).status_code == 200
    assert client.get("/api/conversations", headers=headers).status_code == 200

    # Normal users are blocked from admin-only analytics & evolution routes
    for path in (
        "/api/analytics/overview",
        "/api/analytics/calls",
        "/api/evolution/failures",
        "/api/evolution/proposals",
        "/api/evolution/versions",
    ):
        resp = client.get(path, headers=headers)
        assert resp.status_code == 403, f"Expected 403 for {path}, got {resp.status_code}"

    for path, body in (
        ("/api/evolution/analyze", None),
        ("/api/evolution/rollback", {"version": 1}),
    ):
        resp = client.post(path, json=body, headers=headers)
        assert resp.status_code == 403, f"Expected 403 for {path}, got {resp.status_code}"


def test_admin_user_via_server_env_can_access_analytics_and_evolution(client, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAILS", "owner@example.com")
    headers, _ = register_and_auth_headers(
        client,
        name="Owner Admin",
        email="owner@example.com",
    )

    me_resp = client.get("/api/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["role"] == "admin"

    assert client.get("/api/analytics/overview", headers=headers).status_code == 200
    assert client.get("/api/analytics/calls", headers=headers).status_code == 200
    assert client.get("/api/evolution/failures", headers=headers).status_code == 200
    assert client.get("/api/evolution/proposals", headers=headers).status_code == 200
    assert client.get("/api/evolution/versions", headers=headers).status_code == 200


def test_voice_and_wake_word_preferences_persist(client):
    headers, _ = register_and_auth_headers(
        client,
        name="Mannat",
        email="mannat@example.com",
    )

    patch_resp = client.patch(
        "/api/auth/preferences",
        headers=headers,
        json={
            "speaking_rate": 0.94,
            "speech_output_enabled": True,
            "browser_voice_uri": "Microsoft Neerja Online (Natural) - English (India)",
            "wake_word_enabled": True,
        },
    )
    assert patch_resp.status_code == 200, patch_resp.text
    prefs = patch_resp.json()["preferences"]
    assert prefs["speaking_rate"] == 0.94
    assert prefs["speech_output_enabled"] is True
    assert prefs["browser_voice_uri"] == "Microsoft Neerja Online (Natural) - English (India)"
    assert prefs["wake_word_enabled"] is True

    me_resp = client.get("/api/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["preferences"]["wake_word_enabled"] is True
