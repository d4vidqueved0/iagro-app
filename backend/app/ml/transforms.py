"""Preprocesamiento de inferencia. Debe ser IDÉNTICO al de validación en el entrenamiento.

Confirmado con el notebook de entrenamiento del checkpoint `effb0-2026-11-11-e11`:
imagen RGB → `Resize((224, 224))` (a tamaño fijo, sin conservar la proporción y SIN
`CenterCrop`) → `ToTensor()` → `Normalize` con media y desviación de ImageNet.
"""

import io
from typing import Final

import torch
from PIL import Image, ImageOps, UnidentifiedImageError
from torchvision import transforms

#: (alto, ancho) de entrada del modelo. Una tupla hace que torchvision redimensione la imagen
#: completa a ese tamaño (no el lado menor), igual que en el entrenamiento.
TAMANO: Final[tuple[int, int]] = (224, 224)
MEDIA: Final[tuple[float, float, float]] = (0.485, 0.456, 0.406)
DESVIACION: Final[tuple[float, float, float]] = (0.229, 0.224, 0.225)

_TRANSFORM: Final[transforms.Compose] = transforms.Compose(
    [
        transforms.Resize(TAMANO),
        transforms.ToTensor(),
        transforms.Normalize(MEDIA, DESVIACION),
    ]
)


class ImagenInvalidaError(ValueError):
    """La imagen no se puede decodificar o excede los límites permitidos."""


def decodificar_imagen(datos: bytes, max_pixeles: int) -> Image.Image:
    """Decodifica JPEG/WebP a RGB respetando la orientación EXIF, con tope de píxeles."""
    try:
        with Image.open(io.BytesIO(datos)) as img:
            # Image.open solo lee la cabecera: se valida el tamaño antes de decodificar.
            ancho, alto = img.size
            if ancho * alto > max_pixeles:
                raise ImagenInvalidaError(f"Imagen demasiado grande ({ancho}x{alto})")
            if img.format not in {"JPEG", "WEBP"}:
                raise ImagenInvalidaError(f"Formato no admitido: {img.format}")
            img.load()
            orientada = ImageOps.exif_transpose(img)
            return orientada.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ImagenInvalidaError("No se pudo decodificar la imagen") from exc


def preprocesar(imagen: Image.Image) -> torch.Tensor:
    """Devuelve un tensor (1, 3, 224, 224) listo para el modelo (imagen completa, sin recorte)."""
    tensor = _TRANSFORM(imagen)
    assert isinstance(tensor, torch.Tensor)
    return tensor.unsqueeze(0)
