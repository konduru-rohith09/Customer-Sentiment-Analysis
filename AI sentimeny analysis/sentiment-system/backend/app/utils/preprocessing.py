import re

def clean_text(text: str) -> str:
    # Remove HTML tags if any
    text = re.sub(r'<[^>]+>', '', text)
    # Remove extra whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def preprocess_feedback(text: str) -> str:
    cleaned = clean_text(text)
    # Stopword removal could be added here depending on language,
    # but for transformer models like BERT, full context is usually better.
    # Therefore, we keep it simple to preserve contextual information.
    return cleaned
