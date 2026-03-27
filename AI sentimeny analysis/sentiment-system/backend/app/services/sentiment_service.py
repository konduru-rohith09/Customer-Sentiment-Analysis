from transformers import pipeline
import re
import os
import threading
try:
    import fasttext
except Exception:  # optional dependency
    fasttext = None

try:
    from langdetect import detect as langdetect_detect
except Exception:  # optional dependency
    langdetect_detect = None

try:
    from keybert import KeyBERT
except Exception:  # optional dependency
    KeyBERT = None


def _env_flag(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


ENABLE_GOEMOTIONS = _env_flag("ENABLE_GOEMOTIONS", True)
ENABLE_KEYBERT = _env_flag("ENABLE_KEYBERT", True)
ENABLE_FASTTEXT_LID = _env_flag("ENABLE_FASTTEXT_LID", True)
ENABLE_SENTIMENT_MODEL = _env_flag("ENABLE_SENTIMENT_MODEL", True)

# ── Common positive / negative signal words ──────────────────────────────────
_POSITIVE_WORDS = {
    "excellent","amazing","fantastic","wonderful","great","good","love","loved",
    "perfect","awesome","happy","best","outstanding","superb","brilliant",
    "delightful","beautiful","nice","pleasant","friendly","helpful","fast","quick",
    "smooth","easy","recommend","satisfied","impressed","incredible","terrific",
    "convenient","clean","comfortable","enjoy","enjoyed","appreciate","appreciated",
    "polite","efficient","reliable","useful","effective","affordable","value",
}
_NEGATIVE_WORDS = {
    "bad","poor","terrible","horrible","awful","worst","hate","hated","disappointed",
    "disappointing","slow","broken","useless","rude","unhelpful","expensive","waste",
    "problem","issue","error","bug","crash","defective","damaged","delay","delayed",
    "dirty","uncomfortable","difficult","confusing","complicated","frustrating",
    "annoying","offensive","aggressive","unresponsive","unreliable","scam","fraud",
    "refund","returned","fail","failed","failure","never","disgusting","pathetic",
}

# ── Topic keyword mapping ─────────────────────────────────────────────────────
_TOPIC_KEYWORDS = {
    "Pricing":  {"price","pricing","expensive","cheap","affordable","cost","fee","charge",
                 "value","money","overpriced","discount","refund","billing","invoice"},
    "UX":       {"interface","design","ui","ux","layout","button","navigation","menu",
                 "confusing","intuitive","easy","hard","complicated","simple","clean",
                 "dark","theme","color","font","screen","app","website","page","flow"},
    "Support":  {"support","help","service","agent","team","staff","representative",
                 "response","reply","ticket","chat","call","phone","email","contact",
                 "rude","polite","friendly","helpful","unhelpful","wait","waiting"},
    "Quality":  {"quality","product","item","build","material","durable","broken",
                 "defective","damaged","works","working","functional","premium",
                 "cheap","excellent","poor","best","worst","reliable","unreliable"},
    "Delivery": {"delivery","shipping","courier","package","parcel","arrived","delayed",
                 "delay","late","fast","quick","slow","tracking","return","lost",
                 "damaged","box","packaging"},
    "Performance": {"fast","slow","speed","lag","load","performance","crash","bug",
                    "error","freeze","hang","smooth","responsive","unresponsive"},
}

def _extract_topics(tokens: list) -> list:
    """Return a list of matched topic labels for the given token list."""
    token_set = set(tokens)
    matched = []
    for topic, kws in _TOPIC_KEYWORDS.items():
        if token_set & kws:  # at least one keyword matched
            matched.append(topic)
    return matched


class SentimentClassifier:
    def __init__(self):
        self._lock = threading.Lock()
        self.classifier = None
        if ENABLE_SENTIMENT_MODEL:
            self.classifier = pipeline(
                "sentiment-analysis",
                model="nlptown/bert-base-multilingual-uncased-sentiment",
                top_k=5,
            )
        # Heavy models are loaded lazily to reduce startup time and peak memory.
        self.emotion_classifier = None
        self.fasttext_model = None
        self.keybert_model = None

    def _get_emotion_classifier(self):
        if not ENABLE_GOEMOTIONS:
            return None
        if self.emotion_classifier is None:
            with self._lock:
                if self.emotion_classifier is None:
                    try:
                        self.emotion_classifier = pipeline(
                            "text-classification",
                            model="SamLowe/roberta-base-go_emotions",
                            top_k=5,
                        )
                    except Exception:
                        self.emotion_classifier = None
        return self.emotion_classifier

    def _get_fasttext_model(self):
        if not ENABLE_FASTTEXT_LID or not fasttext:
            return None
        if self.fasttext_model is None:
            with self._lock:
                if self.fasttext_model is None:
                    try:
                        self.fasttext_model = fasttext.load_model("lid.176.bin")
                    except Exception:
                        self.fasttext_model = None
        return self.fasttext_model

    def _get_keybert_model(self):
        if not ENABLE_KEYBERT or not KeyBERT:
            return None
        if self.keybert_model is None:
            with self._lock:
                if self.keybert_model is None:
                    try:
                        self.keybert_model = KeyBERT("all-MiniLM-L6-v2")
                    except Exception:
                        self.keybert_model = None
        return self.keybert_model

    def _rule_based_sentiment(self, tokens_clean: list):
        pos = sum(1 for tok in tokens_clean if tok in _POSITIVE_WORDS)
        neg = sum(1 for tok in tokens_clean if tok in _NEGATIVE_WORDS)
        total_hits = pos + neg
        if total_hits == 0:
            return (
                "Neutral",
                0.5,
                {"positive": 20.0, "neutral": 60.0, "negative": 20.0},
            )

        pos_pct = round(pos / total_hits * 100, 1)
        neg_pct = round(neg / total_hits * 100, 1)
        neu_pct = round(max(0.0, 100.0 - pos_pct - neg_pct), 1)
        if pos > neg:
            sentiment = "Positive"
        elif neg > pos:
            sentiment = "Negative"
        else:
            sentiment = "Neutral"
        confidence = round(max(pos, neg, 1) / max(total_hits, 1), 4)
        return sentiment, confidence, {"positive": pos_pct, "neutral": neu_pct, "negative": neg_pct}

    def detect_language(self, text: str) -> str:
        fasttext_model = self._get_fasttext_model()
        if fasttext_model:
            try:
                labels, _ = fasttext_model.predict(text.replace("\n", " "), k=1)
                code = labels[0].replace("__label__", "")
                if code in {"en", "hi", "gu"}:
                    return code
            except Exception:
                pass
        if langdetect_detect:
            try:
                code = langdetect_detect(text)
                if code in {"en", "hi", "gu"}:
                    return code
            except Exception:
                pass
        return "en"

    def _extract_topics_keybert(self, text: str) -> list:
        keybert_model = self._get_keybert_model()
        if not keybert_model:
            return []
        try:
            kws = keybert_model.extract_keywords(
                text,
                keyphrase_ngram_range=(1, 2),
                stop_words="english",
                top_n=8,
            )
            tokens = []
            for kw, _ in kws:
                tokens.extend(re.findall(r"[a-zA-Z']+", kw.lower()))
            return _extract_topics(tokens)
        except Exception:
            return []

    def _extract_emotions(self, text: str) -> list:
        emotion_classifier = self._get_emotion_classifier()
        if not emotion_classifier:
            return []
        try:
            labels = emotion_classifier(text, truncation=True, max_length=512)[0]
            top = []
            for item in labels[:3]:
                if item["score"] >= 0.08:
                    top.append({"label": item["label"], "score": round(float(item["score"]), 4)})
            return top
        except Exception:
            return []

    def predict(self, text: str):
        """Returns (sentiment, score, breakdown, keywords, topics, emotions, detected_language)."""
        tokens = re.findall(r"[a-zA-Z']+", text.lower())
        tokens_clean = [t.strip("'") for t in tokens if len(t.strip("'")) >= 3]

        if self.classifier:
            results = self.classifier(text, truncation=True, max_length=512)[0]
            pos_score = neu_score = neg_score = 0.0
            for r in results:
                stars = int(r["label"].split()[0])
                s = float(r["score"])
                if stars >= 4:
                    pos_score += s
                elif stars == 3:
                    neu_score += s
                else:
                    neg_score += s
            total = pos_score + neu_score + neg_score or 1.0
            breakdown = {
                "positive": round(pos_score / total * 100, 1),
                "neutral":  round(neu_score / total * 100, 1),
                "negative": round(neg_score / total * 100, 1),
            }
            if pos_score >= neu_score and pos_score >= neg_score:
                sentiment, top_score = "Positive", pos_score / total
            elif neg_score >= pos_score and neg_score >= neu_score:
                sentiment, top_score = "Negative", neg_score / total
            else:
                sentiment, top_score = "Neutral", neu_score / total
        else:
            sentiment, top_score, breakdown = self._rule_based_sentiment(tokens_clean)

        # Keyword + topic extraction
        seen, keywords = set(), []
        for tok in tokens_clean:
            if tok in seen: continue
            seen.add(tok)
            if tok in _POSITIVE_WORDS:
                keywords.append({"word": tok, "type": "positive"})
            elif tok in _NEGATIVE_WORDS:
                keywords.append({"word": tok, "type": "negative"})

        topics = self._extract_topics_keybert(text)
        if not topics:
            topics = _extract_topics(tokens_clean)
        emotions = self._extract_emotions(text)
        detected_language = self.detect_language(text)

        return sentiment, round(top_score, 4), breakdown, keywords, topics, emotions, detected_language


# Singleton
classifier = SentimentClassifier()

def get_sentiment(text: str):
    """Returns (sentiment, score, breakdown, keywords, topics, emotions, detected_language)."""
    return classifier.predict(text)
