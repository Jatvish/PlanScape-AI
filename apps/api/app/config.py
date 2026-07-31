from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        populate_by_name=True,
    )

    vision_provider: Literal["mock", "openai", "gemini", "local_qwen"] = Field(
        default="mock", validation_alias="PLANSCAPE_VISION_PROVIDER"
    )
    openai_api_key: SecretStr | None = Field(default=None, validation_alias="OPENAI_API_KEY")
    openai_vision_model: str = Field(default="gpt-5.4-mini", validation_alias="OPENAI_VISION_MODEL")
    gemini_api_key: SecretStr | None = Field(default=None, validation_alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-pro", validation_alias="GEMINI_MODEL")
    local_vision_base_url: str = Field(
        default="http://127.0.0.1:1234/v1",
        validation_alias="LOCAL_VISION_BASE_URL",
    )
    local_vision_model: str | None = Field(
        default=None,
        validation_alias="LOCAL_VISION_MODEL",
    )
    local_vision_api_key: SecretStr = Field(
        default=SecretStr("lm-studio"),
        validation_alias="LOCAL_VISION_API_KEY",
    )
    local_vision_timeout_seconds: float = Field(
        default=300,
        ge=1,
        le=1800,
        validation_alias="LOCAL_VISION_TIMEOUT_SECONDS",
    )
    max_upload_bytes: int = Field(
        default=20 * 1024 * 1024,
        gt=0,
        validation_alias="PLANSCAPE_MAX_UPLOAD_BYTES",
    )
    max_image_dimension: int = Field(
        default=2400,
        ge=512,
        validation_alias="PLANSCAPE_MAX_IMAGE_DIMENSION",
    )
    pdf_render_scale: float = Field(
        default=2.0,
        gt=0,
        le=6,
        validation_alias="PLANSCAPE_PDF_RENDER_SCALE",
    )
    cors_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        validation_alias="PLANSCAPE_CORS_ORIGINS",
    )
    development_output_dir: Path = Field(
        default=Path("development_output"),
        validation_alias="PLANSCAPE_DEVELOPMENT_OUTPUT_DIR",
    )

    @field_validator("openai_vision_model", "gemini_model")
    @classmethod
    def model_name_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Vision model identifier must not be blank.")
        return value.strip()

    @field_validator("local_vision_model", mode="before")
    @classmethod
    def blank_local_model_is_not_configured(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("local_vision_api_key", mode="before")
    @classmethod
    def blank_local_api_key_uses_compatibility_value(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return "lm-studio"
        return value

    @field_validator("local_vision_base_url")
    @classmethod
    def local_vision_url_must_be_loopback_openai_endpoint(cls, value: str) -> str:
        normalized = value.strip().rstrip("/")
        parsed = urlsplit(normalized)
        if (
            parsed.scheme != "http"
            or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}
            or parsed.username is not None
            or parsed.password is not None
            or parsed.query
            or parsed.fragment
            or parsed.path.rstrip("/") != "/v1"
        ):
            raise ValueError(
                "LOCAL_VISION_BASE_URL must be a loopback HTTP OpenAI-compatible /v1 endpoint."
            )
        return normalized

    @field_validator("openai_api_key", "gemini_api_key", mode="before")
    @classmethod
    def blank_api_key_is_not_configured(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @property
    def allowed_cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
