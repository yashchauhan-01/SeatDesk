"""AI trip search and policy advisory semantic search endpoints (Part C3 & C4)."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from advisories import ADVISORIES
from db import get_db
from llm_client import LLMExtractionError, cosine_similarity, extract_trip_query
from mock_llm import mock_embed
from models import User
from schemas import (
    AdvisoryResult,
    AISearchRequest,
    AISearchResponse,
    CompanionAskRequest,
    CompanionAskResponse,
)
from security import get_optional_current_user
from services import intelligence_service, trip_service

router = APIRouter(tags=["assistant"])


@router.post("/ai/search", response_model=AISearchResponse)
def ai_search(payload: AISearchRequest, db: Session = Depends(get_db)):
    """Extract structured trip criteria from natural language and return top 5 matches."""
    try:
        parsed = extract_trip_query(payload.query)
    except LLMExtractionError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    result = trip_service.search_trips(
        db=db,
        origin=parsed.origin,
        destination=parsed.destination,
        bus_type=parsed.bus_type,
        max_fare=parsed.max_fare_inr,
        page=1,
        limit=5,
    )
    return AISearchResponse(
        parsed=parsed,
        total=result["total"],
        trips=result["items"],
    )


@router.get("/advisories/search", response_model=list[AdvisoryResult])
def search_advisories(
    q: str = Query(..., min_length=3),
    top_k: int = Query(default=3, ge=1, le=8),
):
    """Rank passenger advisories using hashed embeddings and cosine similarity."""
    query_vec = mock_embed(q)
    scored = []
    for adv in ADVISORIES:
        doc_vec = mock_embed(f"{adv['title']} {adv['text']}")
        raw_score = cosine_similarity(query_vec, doc_vec)
        rounded_score = round(raw_score, 4)
        scored.append(
            {
                "id": adv["id"],
                "title": adv["title"],
                "score": rounded_score,
            }
        )

    scored.sort(key=lambda item: (-item["score"], item["id"]))
    return scored[:top_k]


@router.post("/companion/ask", response_model=CompanionAskResponse)
def companion_ask(
    payload: CompanionAskRequest,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Answer passenger travel questions using advisories, trip matching, and user bookings."""
    return intelligence_service.ask_travel_companion(db, payload.question, current_user)
