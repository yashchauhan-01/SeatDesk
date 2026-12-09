"""LLM trip query extraction and hand-written cosine similarity for SeatDesk Part C."""
import math
import os
from pydantic import ValidationError

import config
from mock_llm import mock_parse_trip_request
from schemas import TripQuery


class LLMExtractionError(Exception):
    """Raised when the configured language model returns an empty or invalid reply."""


def extract_trip_query(text: str) -> TripQuery:
    """Parse free-text trip search into a validated TripQuery (mock by default, optional gemini)."""
    mode = os.getenv("LLM_MODE", config.LLM_MODE).strip().lower() or "mock"
    if mode == "mock":
        return _extract_with_mock(text)
    if mode == "gemini":
        return _extract_with_gemini(text)
    raise LLMExtractionError(f"Unsupported LLM_MODE: {mode}")


def _extract_with_mock(text: str) -> TripQuery:
    raw = mock_parse_trip_request(text)
    if not raw or not raw.strip():
        raise LLMExtractionError("Model returned an empty reply")
    try:
        return TripQuery.model_validate_json(raw)
    except (ValidationError, ValueError) as exc:
        raise LLMExtractionError(f"Invalid TripQuery JSON from mock model: {exc}") from exc


def _extract_with_gemini(text: str) -> TripQuery:
    api_key = os.getenv("GEMINI_API_KEY", config.GEMINI_API_KEY).strip()
    fallback = os.getenv("GEMINI_FALLBACK_TO_MOCK", str(config.GEMINI_FALLBACK_TO_MOCK)).strip().lower() in (
        "1",
        "true",
        "yes",
    )
    if not api_key:
        if fallback:
            return _extract_with_mock(text)
        raise LLMExtractionError("GEMINI_API_KEY is not configured")

    try:
        from google import genai
        from google.genai import types
    except ImportError as exc:
        if fallback:
            return _extract_with_mock(text)
        raise LLMExtractionError("google-genai package is not installed") from exc

    model_name = os.getenv("GEMINI_MODEL", config.GEMINI_MODEL).strip() or "gemini-2.5-flash"
    system_instruction = (
        "Extract bus trip filters from the user's request into JSON with keys: "
        "origin (str|null), destination (str|null), max_fare_inr (int|null), "
        "bus_type ('AC Sleeper'|'AC Seater'|'Non-AC Seater'|null). "
        "Known cities: Bengaluru, Chennai, Hyderabad, Pune, Mumbai, Goa."
    )
    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=model_name,
            contents=text,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=TripQuery,
                system_instruction=system_instruction,
            ),
        )
        raw = getattr(response, "text", None) or ""
        if not raw.strip():
            raise LLMExtractionError("Gemini returned an empty reply")
        return TripQuery.model_validate_json(raw)
    except Exception as exc:
        if fallback:
            return _extract_with_mock(text)
        raise LLMExtractionError(f"Gemini trip extraction failed: {exc}") from exc


def cosine_similarity(a: list[float], b: list[float]) -> float:
    """Compute cosine similarity between two equal-length vectors without third-party libraries."""
    if len(a) != len(b):
        raise ValueError("Vectors must have equal length")
    dot = sum(x * y for x, y in zip(a, b))
    mag_a = math.sqrt(sum(x * x for x in a))
    mag_b = math.sqrt(sum(y * y for y in b))
    if mag_a == 0.0 or mag_b == 0.0:
        return 0.0
    return dot / (mag_a * mag_b)
