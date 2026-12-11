from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True
    )

    DATABASE_URL: str = "sqlite:///./data/psychiatrie.db"
    UPLOAD_DIR: str = "./data/uploads"
    WHISPER_MODEL: str = "base"
    WHISPER_DEVICE: str = "cpu"
    WHISPER_COMPUTE_TYPE: str = "int8"
    OLLAMA_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5:1.5b-instruct-q4_K_M"
    OLLAMA_KEEP_ALIVE: int | str = 0
    OLLAMA_TIMEOUT: float = Field(default=600, gt=0)
    SECRET_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=480, gt=0)
    CORS_ORIGINS: list[str] | str = "http://localhost:5173"
    MAX_UPLOAD_MB: int = Field(default=200, gt=0)
    FIRST_ADMIN_EMAIL: str = ""
    FIRST_ADMIN_PASSWORD: str = ""
    FIRST_ADMIN_NAME: str = "Administrateur"
    ENVIRONMENT: str = Field(
        default="development", validation_alias=AliasChoices("ENVIRONMENT", "APP_ENV")
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_origins(cls, value):
        origins = value.split(",") if isinstance(value, str) else value
        return [origin.strip() for origin in origins if origin.strip()]

    @field_validator("OLLAMA_KEEP_ALIVE", mode="before")
    @classmethod
    def parse_keep_alive(cls, value):
        if isinstance(value, str) and value.strip().lstrip("-").isdigit():
            return int(value)
        return value

    @model_validator(mode="after")
    def validate_secret(self):
        if self.ENVIRONMENT.strip().lower() in {"prod", "production"} and not self.SECRET_KEY.strip():
            raise ValueError("SECRET_KEY est obligatoire en production")
        return self


settings = Settings()
