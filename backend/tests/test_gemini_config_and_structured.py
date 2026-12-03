from __future__ import annotations

import json
from types import SimpleNamespace

import pytest

from backend.app.config import Settings
from backend.app.core.exceptions import GeminiServiceError
from backend.app.services.agent_service import AgentService
from backend.app.services.gemini_service import DEFAULT_GEMINI_MODEL, GeminiService
from backend.app.services.improvement_service import GeneratedProposalSchema
from backend.app.services.intent_service import IntentClassification


class _DummyModels:
    def __init__(self, response_text: str, raise_exc: Exception | None = None) -> None:
        self.response_text = response_text
        self.raise_exc = raise_exc
        self.calls: list[dict] = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.raise_exc:
            raise self.raise_exc
        return SimpleNamespace(
            text=self.response_text,
            usage_metadata=SimpleNamespace(
                prompt_token_count=120,
                candidates_token_count=45,
                total_token_count=165,
            ),
        )


class _DummyClient:
    def __init__(self, models: _DummyModels) -> None:
        self.models = models


def test_default_gemini_model_is_3_5_flash_lite():
    settings = Settings(gemini_api_key="test-key", gemini_model="")
    service = GeminiService(settings=settings)
    assert DEFAULT_GEMINI_MODEL == "gemini-3.5-flash-lite"
    assert service._resolve_model() == "gemini-3.5-flash-lite"
    assert Settings(gemini_api_key="test-key").gemini_model == "gemini-3.5-flash-lite"


def test_generate_structured_json_uses_gemini_3_5_flash_lite_and_validates_schema(monkeypatch):
    payload = {
        "intent": "list_appointments",
        "language_detected": "English",
        "extracted_date": "2026-12-03",
        "extracted_start_time": None,
        "extracted_end_time": None,
        "extracted_title": None,
        "extracted_client_name": None,
        "extracted_appointment_id": None,
        "extracted_reason": None,
        "missing_fields": [],
        "confidence": 0.94,
    }
    models = _DummyModels(json.dumps(payload))
    service = GeminiService(settings=Settings(gemini_api_key="test-key"))
    monkeypatch.setattr(service, "_get_client", lambda: _DummyClient(models))

    result, usage_info, latency_ms = service.generate_structured_json(
        prompt="Initialize my today's schedule.",
        schema_model=IntentClassification,
        system_instruction="Classify intent cleanly.",
    )

    assert len(models.calls) == 1
    call = models.calls[0]
    assert call["model"] == "gemini-3.5-flash-lite"
    assert call["contents"] == "Initialize my today's schedule."
    assert call["config"].system_instruction == "Classify intent cleanly."
    assert call["config"].response_mime_type == "application/json"
    assert call["config"].response_schema is IntentClassification
    assert call["config"].temperature == 0.1
    assert result["intent"] == "list_appointments"
    assert result["extracted_date"] == "2026-12-03"
    assert usage_info["token_usage"]["total_tokens"] == 165
    assert latency_ms >= 0


def test_generated_proposal_schema_has_explicit_regression_case_properties(monkeypatch):
    payload = {
        "title": "Improve Hinglish date parsing",
        "description": "Handle kal and aaj consistently",
        "failure_cluster": "date_parsing",
        "system_tone": "calm, concise",
        "hinglish_normalization_hint": "Map kal to tomorrow",
        "rag_top_k": 4,
        "regression_cases": [
            {
                "input": "Kal 4 PM slot book kar do",
                "expected_behavior": "Resolve tomorrow 16:00 and ask confirmation",
            }
        ],
    }
    models = _DummyModels(json.dumps(payload))
    service = GeminiService(settings=Settings(gemini_api_key="test-key"))
    monkeypatch.setattr(service, "_get_client", lambda: _DummyClient(models))

    result, _, _ = service.generate_structured_json(
        prompt="Analyze failures",
        schema_model=GeneratedProposalSchema,
        system_instruction="Propose safe config update.",
    )
    assert result["regression_cases"][0]["input"] == "Kal 4 PM slot book kar do"


def test_generate_text_and_error_handling(monkeypatch):
    models = _DummyModels("Your schedule for today is clear.")
    service = GeminiService(settings=Settings(gemini_api_key="test-key"))
    monkeypatch.setattr(service, "_get_client", lambda: _DummyClient(models))

    text, usage_info, _ = service.generate_text(
        prompt="Summarize schedule",
        system_instruction="Be concise.",
    )
    assert models.calls[0]["model"] == "gemini-3.5-flash-lite"
    assert text == "Your schedule for today is clear."
    assert usage_info["token_usage"]["prompt_tokens"] == 120

    empty_models = _DummyModels("   ")
    monkeypatch.setattr(service, "_get_client", lambda: _DummyClient(empty_models))
    with pytest.raises(GeminiServiceError, match="empty structured response"):
        service.generate_structured_json(
            prompt="p",
            schema_model=IntentClassification,
            system_instruction="s",
        )

    failing_models = _DummyModels("", raise_exc=RuntimeError("404 NOT_FOUND"))
    monkeypatch.setattr(service, "_get_client", lambda: _DummyClient(failing_models))
    with pytest.raises(GeminiServiceError, match="Gemini API request failed"):
        service.generate_text(prompt="p", system_instruction="s")


def test_agent_service_uses_configured_gemini_3_5_flash_lite(test_db):
    agent = AgentService(test_db)
    assert agent.gemini._resolve_model() == "gemini-3.5-flash-lite"
    assert agent.intent_service.gemini is agent.gemini
