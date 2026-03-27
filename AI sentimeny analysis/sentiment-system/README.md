# AI Customer Sentiment Analysis System

A production-ready system to collect, analyze, and visualize customer sentiment using a multilingual HuggingFace model, FastAPI, MongoDB, and React (Vite).

## 1. Features
- **Multilingual Support:** Handles English, Hindi, Gujarati, and automatically infers language semantic meaning using robust transformer pipelines (`nlptown/bert-base-multilingual-uncased-sentiment`).
- **High Performance:** Async architecture using `motor` for MongoDB and FastAPI.
- **Dynamic Dashboard:** Real-time analytics view built with `recharts`.
- **Modern UI:** Tailwind CSS and Lucide React icons.

## 2. Directory Structure
```
sentiment-system/
│
├── backend/            # FastAPI python application
│   ├── app/            # Source code and routes
│   └── requirements.txt
│
└── frontend/           # React + Vite frontend
    ├── src/            # Components, API utility
    └── tailwind.config.js
```

## 3. Local Setup Instructions

### Prerequisites
- Python 3.9+
- Node.js 18+
- MongoDB (running locally or a free Atlas URI)

### Backend Setup
1. Navigate to the backend folder:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   # Windows
   .\venv\Scripts\activate
   # Mac/Linux
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the server (runs on `http://localhost:8000`):
   ```bash
   uvicorn app.main:app --reload
   ```

Optional backend model toggles for lower-RAM systems (`backend/.env`):
```env
ENABLE_GOEMOTIONS=true
ENABLE_KEYBERT=true
ENABLE_FASTTEXT_LID=true
ENABLE_SENTIMENT_MODEL=true
```
- Set any of these to `false` to reduce model memory usage and startup overhead.
- Heavy models are now lazy-loaded, so they initialize only when first needed.
- If `ENABLE_SENTIMENT_MODEL=false`, the backend uses a lightweight rule-based sentiment fallback.

### Frontend Setup
1. Navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server (runs on `http://localhost:5173`):
   ```bash
   npm run dev
   ```

## 4. API Examples
**POST `/api/sentiment/analyze`**
```bash
curl -X POST http://localhost:8000/api/sentiment/analyze \
     -H "Content-Type: application/json" \
     -d '{"feedback_text": "This product is fantastic and really helped our team!", "language": "en"}'
```
*Response:*
```json
{
  "feedback_text": "This product is fantastic and really helped our team!",
  "user_id": null,
  "language": "en",
  "id": "abc-123",
  "sentiment": "Positive",
  "score": 0.89,
  "timestamp": "2023-10-12T10:00:00"
}
```

**GET `/api/sentiment/analytics`**
```bash
curl -X GET http://localhost:8000/api/sentiment/analytics
```

## 5. Deployment Guide

### Database (MongoDB Atlas)
1. Create a free cluster on MongoDB Atlas.
2. Under "Database Access", create a user and password.
3. Under "Network Access", allow your IP or `0.0.0.0/0`.
4. Copy your connection string (`mongodb+srv://...`).

### Backend (Render / Railway)
1. Initialize a Git repository and push the project to GitHub.
2. In Render, create a new **Web Service**.
3. Choose your GitHub repository.
4. Set Root Directory to `backend`.
5. Environment: `Python`
6. Build Command: `pip install -r requirements.txt`
7. Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
8. Add Environment Variable:
   - `MONGODB_URL`: Your MongoDB Atlas connection string.

### Frontend (Vercel)
1. In Vercel, "Add New Project" and import your GitHub repository.
2. Set Framework Preset to **Vite**.
3. Set the Root Directory to `frontend`.
4. **Important**: You need to update `frontend/src/api.js` to point to the live Render backend URL instead of `localhost:8000`. You can do this by adding `.env` variables or replacing it directly before deploying.
5. Click **Deploy**.

## 6. Scalability & Advanced Tuning Suggestions
- **Redis Queue implementation:** For millions of reqs/day, offload the ML inference to a Celery worker using Redis as a broker rather than doing it sync-async directly in the request lifecycle.
- **Fine-tuned BERT:** You can easily swap out `nlptown/bert...` with your own path to a `.pt` model located locally simply by changing the HuggingFace `pipeline()` parameter in `app/services/sentiment_service.py`.
- **Logging/Monitoring:** Integrate DataDog or Sentry in the `app/main.py` middleware to trace inference lag times.
