# backend/app/config.py
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./data/psychiatrie.db"
    UPLOAD_DIR: str = "./data/uploads"
    WHISPER_MODEL: str = "large-v3"          # small/medium/large-v3
    WHISPER_DEVICE: str = "cpu"              # ou "cuda" si GPU
    LLM_BACKEND: str = "ollama"              # ollama | openai
    OLLAMA_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "mistral:7b-instruct-q4_K_M"
    OPENAI_API_KEY: str = ""
    
    class Config:
        env_file = ".env"

settings = Settings()