"""Configuración del servicio leída desde variables de entorno (o backend/.env)."""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Roya Trigo API"
    api_version: str = "1.0.0"

    supabase_url: str = ""
    supabase_jwt_secret: SecretStr = SecretStr("")
    supabase_jwks_url: str = ""
    supabase_jwt_audience: str = "authenticated"
    # Solo backend: toda operación con esta llave debe validar propiedad del predio.
    supabase_service_role_key: SecretStr = SecretStr("")
    # Llave pública (anon/publishable): las RPC de dictamen y prescripción se envían con ella y
    # el JWT del usuario, para que Postgres vuelva a validar con auth.uid() (Fase 8).
    supabase_anon_key: str = ""
    storage_bucket: str = "evidencias-campo"
    http_timeout_s: float = 15.0

    model_checkpoint_path: str = "weights/efficientnetb0_mejor.pth"
    # Render (build desde GitHub, sin el .pth): si el checkpoint no está en disco se descarga de
    # este repositorio de modelo privado de Hugging Face con un token de solo lectura.
    # Vacío = solo archivo local.
    hf_model_repo: str = ""
    hf_model_revision: str = ""
    hf_token: SecretStr = SecretStr("")
    hf_cache_dir: str = ""
    checkpoint_version: str = ""
    # Hash SHA-256 esperado del checkpoint (vacío = no se verifica; obligatorio en producción).
    checkpoint_sha256: str = ""
    # En producción (Cloud Run) el contenedor no arranca si el modelo no carga.
    model_required: bool = False
    torch_threads: int = 1

    max_image_bytes: int = 5 * 1024 * 1024  # igual al límite del bucket
    max_image_pixels: int = 40_000_000

    cors_origins: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
