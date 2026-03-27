from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from datetime import datetime
from ..models import FeedbackResponse
from ..database import feedback_collection
from ..services.sentiment_service import get_sentiment
from ..utils.preprocessing import preprocess_feedback
import logging

logger = logging.getLogger(__name__)
crud_router = APIRouter(prefix="/api/feedback", tags=["Feedback CRUD"])

# ── READ all with pagination & optional sentiment filter ─────────────────────
@crud_router.get("/")
async def list_feedback(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    sentiment: Optional[str] = Query(None, description="Filter: Positive | Neutral | Negative"),
    search: Optional[str] = Query(None, description="Full-text search in feedback_text"),
):
    skip = (page - 1) * size
    query: dict = {}

    if sentiment and sentiment in ("Positive", "Neutral", "Negative"):
        query["sentiment"] = sentiment

    if search:
        query["feedback_text"] = {"$regex": search, "$options": "i"}

    total = await feedback_collection.count_documents(query)
    cursor = (
        feedback_collection.find(query)
        .sort("timestamp", -1)
        .skip(skip)
        .limit(size)
    )
    items = await cursor.to_list(length=size)

    # Normalise _id → id
    for item in items:
        item["id"]  = item.pop("_id")

    return {
        "total": total,
        "page": page,
        "size": size,
        "pages": max(1, -(-total // size)),   # ceiling division
        "items": items,
    }

# ── READ single ──────────────────────────────────────────────────────────────
@crud_router.get("/{feedback_id}")
async def get_feedback(feedback_id: str):
    doc = await feedback_collection.find_one({"_id": feedback_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Feedback not found")
    doc["id"] = doc.pop("_id")
    return doc

# ── UPDATE (optionally re-run AI analysis) ───────────────────────────────────
@crud_router.put("/{feedback_id}")
async def update_feedback(feedback_id: str, payload: dict):
    doc = await feedback_collection.find_one({"_id": feedback_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Feedback not found")

    update_fields: dict = {}

    new_text = payload.get("feedback_text")
    if new_text and new_text.strip():
        clean = preprocess_feedback(new_text.strip())
        sentiment, score = get_sentiment(clean)
        update_fields["feedback_text"] = new_text.strip()
        update_fields["sentiment"] = sentiment
        update_fields["score"] = score
        update_fields["updated_at"] = datetime.utcnow()
    else:
        # Allow updating metadata fields without re-analysis
        for field in ("user_id", "language"):
            if field in payload:
                update_fields[field] = payload[field]
        if not update_fields:
            raise HTTPException(status_code=400, detail="No valid fields to update")

    await feedback_collection.update_one({"_id": feedback_id}, {"$set": update_fields})
    updated = await feedback_collection.find_one({"_id": feedback_id})
    updated["id"] = updated.pop("_id")
    return updated

# ── DELETE single ────────────────────────────────────────────────────────────
@crud_router.delete("/{feedback_id}")
async def delete_feedback(feedback_id: str):
    result = await feedback_collection.delete_one({"_id": feedback_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Feedback not found")
    return {"deleted": True, "id": feedback_id}

# ── DELETE bulk (by sentiment label, or all) ─────────────────────────────────
@crud_router.delete("/")
async def delete_all_feedback(sentiment: Optional[str] = Query(None)):
    query = {}
    if sentiment and sentiment in ("Positive", "Neutral", "Negative"):
        query["sentiment"] = sentiment
    result = await feedback_collection.delete_many(query)
    return {"deleted_count": result.deleted_count}
