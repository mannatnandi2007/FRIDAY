from __future__ import annotations

import sys
from pathlib import Path

_REPO_ROOT = str(Path(__file__).resolve().parents[2])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

import mongomock
import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import rate_limiter
from backend.app.database import ensure_indexes, set_database_override
from backend.app.main import app


@pytest.fixture()
def test_db():
    client = mongomock.MongoClient()
    db = client["friday_test_db"]
    ensure_indexes(db)
    set_database_override(db)
    rate_limiter._hits.clear()
    yield db
    set_database_override(None)
    client.close()


@pytest.fixture()
def client(test_db):
    with TestClient(app) as tc:
        yield tc


def register_and_auth_headers(
    client: TestClient,
    *,
    name: str = "Aarav Test",
    email: str = "aarav@example.com",
    password: str = "StrongPass123!",
    pin: str = "4321",
) -> tuple[dict, str]:
    resp = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "phone": "+91 98201 00000",
            "password": password,
            "pin": pin,
            "preferred_language": "Hinglish",
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]["id"]
