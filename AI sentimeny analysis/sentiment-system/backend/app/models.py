from pydantic import BaseModel, ConfigDict
from datetime import datetime
from typing import Optional, List, Dict, Any

class FeedbackRequest(BaseModel):
    feedback_text: str
    user_id: Optional[str] = None
    language: Optional[str] = None          # 'en', 'hi', 'gu' or auto-detected
    submitter_name: Optional[str] = None    # optional user profile
    submitter_email: Optional[str] = None   # optional user profile

class FeedbackResponse(FeedbackRequest):
    id: str
    sentiment: str
    score: float
    timestamp: datetime
    breakdown: Optional[Dict[str, float]] = None    # { positive, neutral, negative } %
    keywords: Optional[List[Dict[str, str]]] = None # [{ word, type }]
    topics: Optional[List[str]] = None              # ['Pricing', 'UX', ...]
    suggestions: Optional[List[str]] = None         # response suggestions for negative
    emotions: Optional[List[Dict[str, Any]]] = None
    text_source: Optional[str] = None               # text | pdf | ocr-tesseract | ocr-paddle

    model_config = ConfigDict(populate_by_name=True)

class SentimentAnalytics(BaseModel):
    total_feedback: int
    positive_percentage: float
    neutral_percentage: float
    negative_percentage: float
    today_count: int = 0
    by_language: Optional[List[Dict[str, Any]]] = None  # [{language, positive, neutral, negative}]
    top_emotions: Optional[List[Dict[str, Any]]] = None
