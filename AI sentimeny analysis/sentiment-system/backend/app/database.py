import motor.motor_asyncio
import os
from pydantic_settings import BaseSettings
from pydantic_settings import SettingsConfigDict

class Settings(BaseSettings):
    mongodb_url: str = "mongodb://localhost:27017" # Default local, can be overridden by env variable
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()

client = motor.motor_asyncio.AsyncIOMotorClient(settings.mongodb_url)
database = client.sentiment_db
feedback_collection = database.get_collection("feedback")
