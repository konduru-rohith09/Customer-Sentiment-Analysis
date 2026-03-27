from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routers import sentiment
from .routers.crud import crud_router

app = FastAPI(
    title="AI Customer Sentiment Analysis API",
    description="API for processing and aggregating customer sentiment using HuggingFace Transformers and MongoDB.",
    version="1.0.0"
)

# Configure CORS for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # For production, specify the allowed origins (e.g. ["http://localhost:5173", "https://yourfrontend.com"])
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(sentiment.router)
app.include_router(crud_router)

@app.get("/")
async def root():
    return {"message": "AI Customer Sentiment Analysis API is running."}
