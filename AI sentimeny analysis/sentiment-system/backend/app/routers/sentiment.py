from fastapi import APIRouter, HTTPException, UploadFile, File, Response
from datetime import datetime, date, timedelta
from ..models import FeedbackRequest, FeedbackResponse, SentimentAnalytics
from ..database import feedback_collection
from ..services.sentiment_service import get_sentiment
from ..services.suggestion_service import generate_suggestions
from ..utils.preprocessing import preprocess_feedback
from ..utils.file_extraction import extract_text_from_pdf, extract_text_from_image, TesseractNotAvailable
import uuid
import logging
import csv
import io
import json

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/sentiment", tags=["Sentiment"])

ALLOWED_TYPES = {
    "application/pdf": "pdf",
    "image/png": "image",
    "image/jpeg": "image",
    "image/jpg": "image",
    "image/webp": "image",
    "image/bmp": "image",
    "image/tiff": "image",
}

# ── Core analysis helper ──────────────────────────────────────────────────────
async def _run_analysis(
    feedback_text: str,
    user_id: str = None,
    language: str = None,
    submitter_name: str = None,
    submitter_email: str = None,
    text_source: str = "text",
) -> FeedbackResponse:
    clean_text = preprocess_feedback(feedback_text)
    sentiment_label, confidence_score, breakdown, keywords, topics, emotions, detected_language = get_sentiment(clean_text)
    suggestions = generate_suggestions(sentiment_label, topics, keywords)
    resolved_language = detected_language if (language in (None, "", "auto")) else language

    doc_id = str(uuid.uuid4())
    timestamp = datetime.utcnow()

    await feedback_collection.insert_one({
        "_id": doc_id,
        "feedback_text": feedback_text,
        "user_id": user_id,
        "language": resolved_language,
        "submitter_name": submitter_name,
        "submitter_email": submitter_email,
        "sentiment": sentiment_label,
        "score": confidence_score,
        "breakdown": breakdown,
        "keywords": keywords,
        "topics": topics,
        "emotions": emotions,
        "suggestions": suggestions,
        "text_source": text_source,
        "timestamp": timestamp
    })

    return FeedbackResponse(
        id=doc_id,
        feedback_text=feedback_text,
        user_id=user_id,
        language=resolved_language,
        submitter_name=submitter_name,
        submitter_email=submitter_email,
        sentiment=sentiment_label,
        score=confidence_score,
        breakdown=breakdown,
        keywords=keywords,
        topics=topics,
        emotions=emotions,
        suggestions=suggestions,
        text_source=text_source,
        timestamp=timestamp
    )


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/analyze", response_model=FeedbackResponse)
async def analyze_feedback(request: FeedbackRequest):
    """Analyze plain text feedback."""
    try:
        return await _run_analysis(
            request.feedback_text, request.user_id, request.language,
            request.submitter_name, request.submitter_email
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/preview")
async def preview_sentiment(request: FeedbackRequest):
    """Quick preview – runs the model but does NOT save to DB."""
    try:
        clean_text = preprocess_feedback(request.feedback_text)
        sentiment, score, breakdown, _, topics, emotions, detected_language = get_sentiment(clean_text)
        return {
            "sentiment": sentiment,
            "score": round(score, 4),
            "breakdown": breakdown,
            "topics": topics,
            "emotions": emotions,
            "language": detected_language,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyze/file", response_model=FeedbackResponse)
async def analyze_file(file: UploadFile = File(...)):
    """Upload PDF or image; extract text, then analyze sentiment."""
    content_type = file.content_type or ""
    file_kind = ALLOWED_TYPES.get(content_type)
    if not file_kind:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file type '{content_type}'. Allowed: PDF and images (PNG, JPG, WEBP, BMP, TIFF)."
        )
    try:
        file_bytes = await file.read()
        if file_kind == "pdf":
            extracted_text = extract_text_from_pdf(file_bytes)
            text_source = "pdf"
        else:
            try:
                extracted_text = extract_text_from_image(file_bytes)
                text_source = "ocr-tesseract"
            except TesseractNotAvailable as e:
                raise HTTPException(status_code=422, detail=str(e))

        if not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail="No text could be extracted from this file."
            )

        extracted_text = extracted_text[:2000]
        logger.info(f"Extracted {len(extracted_text)} chars from {file.filename}")
        return await _run_analysis(extracted_text, language="auto", text_source=text_source)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"File analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/analytics", response_model=SentimentAnalytics)
async def get_analytics():
    try:
        # Overall sentiment counts
        results = await feedback_collection.aggregate(
            [{"$group": {"_id": "$sentiment", "count": {"$sum": 1}}}]
        ).to_list(length=None)

        total = 0
        counts = {"Positive": 0, "Neutral": 0, "Negative": 0}
        for r in results:
            label = r["_id"]
            if label in counts:
                counts[label] = r["count"]
            total += r["count"]

        # Today's count
        today_start = datetime.combine(date.today(), datetime.min.time())
        today_count = await feedback_collection.count_documents(
            {"timestamp": {"$gte": today_start}}
        )

        # Language comparison breakdown
        lang_pipeline = [
            {"$match": {"language": {"$ne": None}}},
            {"$group": {
                "_id": {"language": "$language", "sentiment": "$sentiment"},
                "count": {"$sum": 1}
            }}
        ]
        lang_results = await feedback_collection.aggregate(lang_pipeline).to_list(length=None)

        # Build by_language list
        lang_map = {}
        for r in lang_results:
            lang = r["_id"]["language"] or "unknown"
            sent = r["_id"]["sentiment"]
            cnt  = r["count"]
            if lang not in lang_map:
                lang_map[lang] = {"language": lang, "Positive": 0, "Neutral": 0, "Negative": 0, "total": 0}
            if sent in lang_map[lang]:
                lang_map[lang][sent] += cnt
            lang_map[lang]["total"] += cnt

        by_language = []
        for lang, d in lang_map.items():
            t = d["total"] or 1
            by_language.append({
                "language": lang,
                "positive": round(d["Positive"] / t * 100, 1),
                "neutral":  round(d["Neutral"]  / t * 100, 1),
                "negative": round(d["Negative"] / t * 100, 1),
                "count": d["total"],
            })
        by_language.sort(key=lambda x: x["count"], reverse=True)

        if total == 0:
            return SentimentAnalytics(
                total_feedback=0, positive_percentage=0.0,
                neutral_percentage=0.0, negative_percentage=0.0,
                today_count=0, by_language=[]
            )

        emotion_pipeline = [
            {"$unwind": {"path": "$emotions", "preserveNullAndEmptyArrays": False}},
            {"$group": {"_id": "$emotions.label", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 5},
        ]
        top_emotions_raw = await feedback_collection.aggregate(emotion_pipeline).to_list(length=5)
        top_emotions = [{"label": e["_id"], "count": e["count"]} for e in top_emotions_raw if e.get("_id")]

        return SentimentAnalytics(
            total_feedback=total,
            positive_percentage=round((counts["Positive"] / total) * 100, 2),
            neutral_percentage=round((counts["Neutral"]  / total) * 100, 2),
            negative_percentage=round((counts["Negative"] / total) * 100, 2),
            today_count=today_count,
            by_language=by_language,
            top_emotions=top_emotions,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/alerts")
async def get_alerts():
    """Return high-confidence (>=0.75) Negative feedback from the last 24 hours."""
    try:
        since = datetime.utcnow() - timedelta(hours=24)
        cursor = feedback_collection.find(
            {"sentiment": "Negative", "score": {"$gte": 0.75}, "timestamp": {"$gte": since}},
            {"_id": 1, "feedback_text": 1, "score": 1, "timestamp": 1,
             "topics": 1, "submitter_name": 1}
        ).sort("timestamp", -1).limit(10)
        items = await cursor.to_list(length=10)
        for item in items:
            item["id"] = str(item.pop("_id"))
            if "timestamp" in item:
                item["timestamp"] = item["timestamp"].isoformat()
            item["feedback_text"] = item["feedback_text"][:150]
        return {"alerts": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/export")
async def export_feedback(format: str = "csv", sentiment: str = None,
                          from_date: str = None, to_date: str = None):
    """Export feedback as CSV or JSON with optional filters."""
    try:
        query = {}
        if sentiment and sentiment in ("Positive", "Neutral", "Negative"):
            query["sentiment"] = sentiment
        if from_date or to_date:
            ts_filter = {}
            if from_date:
                ts_filter["$gte"] = datetime.strptime(from_date, "%Y-%m-%d")
            if to_date:
                ts_filter["$lte"] = datetime.strptime(to_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
            query["timestamp"] = ts_filter

        cursor = feedback_collection.find(query).sort("timestamp", -1)
        items = await cursor.to_list(length=5000)

        for item in items:
            item["id"] = str(item.pop("_id"))
            if "timestamp" in item:
                item["timestamp"] = item["timestamp"].isoformat()
            # Flatten topics to comma-separated for CSV
            item["topics"] = ", ".join(item.get("topics") or [])
            item.pop("breakdown", None)
            item.pop("keywords", None)
            item.pop("suggestions", None)

        if format == "json":
            return Response(
                content=json.dumps(items, indent=2),
                media_type="application/json",
                headers={"Content-Disposition": "attachment; filename=feedback_export.json"}
            )

        output = io.StringIO()
        fields = ["id", "feedback_text", "sentiment", "score", "topics",
                  "language", "user_id", "submitter_name", "submitter_email", "timestamp"]
        writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(items)
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=feedback_export.csv"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/list")
async def list_feedback(page: int = 1, limit: int = 10,
                        sentiment: str = None, search: str = None):
    """Paginated list of feedback with optional filters."""
    try:
        query = {}
        if sentiment:
            query["sentiment"] = sentiment
        if search:
            query["feedback_text"] = {"$regex": search, "$options": "i"}

        skip = (page - 1) * limit
        total = await feedback_collection.count_documents(query)
        cursor = feedback_collection.find(query).sort("timestamp", -1).skip(skip).limit(limit)
        items = await cursor.to_list(length=limit)
        for item in items:
            item["id"] = item.pop("_id")
        return {
            "items": items,
            "total": total,
            "page": page,
            "pages": max(1, -(-total // limit))  # ceiling division
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/recent")
async def get_recent(limit: int = 10):
    """Return the most recent feedback entries for the live feed."""
    try:
        cursor = feedback_collection.find(
            {},
            {"_id": 1, "feedback_text": 1, "sentiment": 1, "score": 1, "timestamp": 1}
        ).sort("timestamp", -1).limit(limit)
        items = await cursor.to_list(length=limit)
        for item in items:
            item["id"] = item.pop("_id")
            item["feedback_text"] = item["feedback_text"][:120]
        return {"items": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{feedback_id}", response_model=FeedbackResponse)
async def get_feedback(feedback_id: str):
    item = await feedback_collection.find_one({"_id": feedback_id})
    if not item:
        raise HTTPException(status_code=404, detail="Feedback not found")
    item["id"] = item.pop("_id")
    return FeedbackResponse(**item)


@router.put("/{feedback_id}", response_model=FeedbackResponse)
async def update_feedback(feedback_id: str, request: FeedbackRequest):
    existing = await feedback_collection.find_one({"_id": feedback_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Feedback not found")
    clean_text = preprocess_feedback(request.feedback_text)
    sentiment_label, confidence_score, breakdown, keywords, topics, emotions, detected_language = get_sentiment(clean_text)
    suggestions = generate_suggestions(sentiment_label, topics, keywords)
    await feedback_collection.update_one(
        {"_id": feedback_id},
        {"$set": {
            "feedback_text": request.feedback_text,
            "language": request.language or detected_language,
            "sentiment": sentiment_label,
            "score": confidence_score,
            "breakdown": breakdown,
            "keywords": keywords,
            "topics": topics,
            "emotions": emotions,
            "suggestions": suggestions,
        }}
    )
    updated = await feedback_collection.find_one({"_id": feedback_id})
    updated["id"] = updated.pop("_id")
    return FeedbackResponse(**updated)


@router.delete("/{feedback_id}")
async def delete_feedback(feedback_id: str):
    result = await feedback_collection.delete_one({"_id": feedback_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Feedback not found")
    return {"message": "Deleted successfully"}


@router.delete("/bulk/delete")
async def bulk_delete(sentiment: str = None):
    query = {"sentiment": sentiment} if sentiment else {}
    result = await feedback_collection.delete_many(query)
    return {"deleted_count": result.deleted_count}
