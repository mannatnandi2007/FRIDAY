from __future__ import annotations

import json
import time
from typing import Any, Dict, Optional, Tuple, Type

from google import genai
from google.genai import types
from pydantic import BaseModel

from ..config import Settings, get_settings
from ..core.exceptions import GeminiServiceError
from ..core.logging import logger


DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def _estimate_gemini_cost_usd(
    prompt_tokens: Optional[int],
    output_tokens: Optional[int],
) -> Optional[float]:
    if prompt_tokens is None or output_tokens is None:
        return None
    # Conservative standard Gemini Flash pricing estimate ($0.15/1M input, $0.60/1M output)
    cost = (prompt_tokens * 0.15 + output_tokens * 0.60) / 1_000_000
    return round(cost, 6)


class GeminiService:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()

    def is_configured(self) -> bool:
        return bool(self.settings.gemini_api_key)

    def _resolve_model(self) -> str:
        return (self.settings.gemini_model or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL

    def _get_client(self) -> genai.Client:
        if not self.settings.gemini_api_key:
            raise GeminiServiceError(
                "GEMINI_API_KEY environment variable is not configured."
            )
        return genai.Client(api_key=self.settings.gemini_api_key)

    def _extract_usage(self, response: Any) -> Dict[str, Any]:
        usage = getattr(response, "usage_metadata", None)
        if not usage:
            return {"token_usage": None, "estimated_cost": None}
        prompt_t = getattr(usage, "prompt_token_count", None)
        output_t = getattr(usage, "candidates_token_count", None)
        total_t = getattr(usage, "total_token_count", None)
        if prompt_t is None and output_t is None and total_t is None:
            return {"token_usage": None, "estimated_cost": None}
        token_usage = {
            "prompt_tokens": int(prompt_t or 0),
            "output_tokens": int(output_t or 0),
            "total_tokens": int(total_t or ((prompt_t or 0) + (output_t or 0))),
        }
        return {
            "token_usage": token_usage,
            "estimated_cost": _estimate_gemini_cost_usd(prompt_t, output_t),
        }

    def generate_structured_json(
        self,
        *,
        prompt: str,
        schema_model: Type[BaseModel],
        system_instruction: str,
    ) -> Tuple[Dict[str, Any], Dict[str, Any], float]:
        client = self._get_client()
        start = time.perf_counter()
        try:
            response = client.models.generate_content(
                model=self._resolve_model(),
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=schema_model,
                    temperature=0.1,
                ),
            )
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            raw_text = (response.text or "").strip()
            if not raw_text:
                raise GeminiServiceError("Gemini returned an empty structured response.")
            parsed = json.loads(raw_text)
            validated = schema_model.model_validate(parsed).model_dump()
            usage_info = self._extract_usage(response)
            return validated, usage_info, latency_ms
        except GeminiServiceError:
            raise
        except Exception as exc:
            logger.error("Gemini structured generation failed: %s", exc)
            raise GeminiServiceError(f"Gemini API request failed: {exc}") from exc

    def generate_text(
        self,
        *,
        prompt: str,
        system_instruction: str,
        temperature: float = 0.4,
    ) -> Tuple[str, Dict[str, Any], float]:
        client = self._get_client()
        start = time.perf_counter()
        try:
            response = client.models.generate_content(
                model=self._resolve_model(),
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                ),
            )
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            text = (response.text or "").strip()
            if not text:
                raise GeminiServiceError("Gemini returned an empty response.")
            usage_info = self._extract_usage(response)
            return text, usage_info, latency_ms
        except GeminiServiceError:
            raise
        except Exception as exc:
            logger.error("Gemini text generation failed: %s", exc)
            raise GeminiServiceError(f"Gemini API request failed: {exc}") from exc
