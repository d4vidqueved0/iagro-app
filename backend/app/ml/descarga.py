"""Ubicación del checkpoint: archivo local o descarga desde un repositorio PRIVADO de Hugging Face.

En Render la imagen se construye desde GitHub, donde el .pth no está (lo ignora Git): el
checkpoint vive en un repositorio de modelo privado de Hugging Face y se descarga al arrancar con
un token de solo lectura (secreto `HF_TOKEN`).
La integridad la verifica después `cargar_modelo` con `CHECKPOINT_SHA256`, igual que en local.
"""

import logging
from pathlib import Path

from app.core.config import Settings
from app.ml.model import CheckpointInvalidoError

logger = logging.getLogger("roya.api")


def resolver_checkpoint(settings: Settings) -> Path:
    """Ruta local del checkpoint; si no existe y hay `HF_MODEL_REPO`, lo descarga a la caché."""
    local = Path(settings.model_checkpoint_path)
    if local.is_file() or not settings.hf_model_repo:
        return local  # Si no existe, cargar_modelo informa "No existe el checkpoint".

    from huggingface_hub import hf_hub_download  # Solo se importa si hay que descargar.

    token = settings.hf_token.get_secret_value() or None
    logger.info("Descargando checkpoint %s de %s", local.name, settings.hf_model_repo)
    try:
        ruta = hf_hub_download(
            repo_id=settings.hf_model_repo,
            filename=local.name,
            revision=settings.hf_model_revision or None,
            token=token,
            cache_dir=settings.hf_cache_dir or None,
        )
    except Exception as exc:  # Red, token inválido o archivo inexistente: sin modelo.
        raise CheckpointInvalidoError(
            f"No se pudo descargar el checkpoint de {settings.hf_model_repo}: {type(exc).__name__}"
        ) from exc
    return Path(ruta)
