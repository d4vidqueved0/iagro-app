"""Filtros previos y posteriores a la inferencia: evitan clasificar lo que no es una hoja.

El modelo de 5 clases siempre elige una clase, aunque la foto sea negra, una pared o el
cielo. Estos filtros rechazan la foto (HTTP 422, sin guardar en `predicciones_ia`) cuando:

- antes de inferir, la imagen está demasiado oscura, sobreexpuesta, plana/desenfocada o casi
  no tiene píxeles verdes o amarillos (los de una hoja de trigo, aun enferma);
- después de inferir, la distribución es poco concluyente (confianza máxima baja o entropía
  casi uniforme).

Trabajan sobre una miniatura propia: la imagen que recibe el modelo no se modifica, así el
preprocesamiento queda idéntico al del entrenamiento (CLAUDE.md §5.5).
"""

import math
from collections.abc import Sequence
from typing import Final

import numpy as np
from PIL import Image

#: Todo mensaje de rechazo empieza así; la app lo reconoce para mostrar un aviso amigable.
PREFIJO_FOTO_NO_APTA: Final[str] = "Foto no apta: "

LADO_MINIATURA: Final[int] = 256
BRILLO_MIN: Final[float] = 25.0
BRILLO_MAX: Final[float] = 245.0
#: Desviación estándar mínima de la luminancia (0–255): por debajo, la imagen es plana.
CONTRASTE_MIN: Final[float] = 8.0
#: Gama foliar en HSV: tono 35°–170° (amarillo y verde), saturación y valor mínimos. Excluye el
#: marrón y el ocre (15°–35°): con ellos, una foto de madera, cartón, piel o tierra pasaba el filtro
#: y el modelo la clasificaba con confianza alta (QA fase 5, hallazgo 3).
TONO_FOLIAR_GRADOS: Final[tuple[float, float]] = (35.0, 170.0)
SATURACION_MIN: Final[float] = 0.15
VALOR_MIN: Final[float] = 0.12
#: Basta un 3 %: una hoja angosta sobre fondo blanco ocupa poco de la foto. En 407 fotos reales
#: de hojas de trigo (sanas, septoria y roya amarilla) el 1.er percentil es 3,9 %, y en texturas
#: de madera, cartón, piel o tierra la proporción es ≈ 0 %.
PROPORCION_FOLIAR_MIN: Final[float] = 0.03
#: Incertidumbre del modelo.
CONFIANZA_MIN: Final[float] = 0.55
ENTROPIA_NORMALIZADA_MAX: Final[float] = 0.82

MENSAJE_OSCURA: Final[str] = (
    PREFIJO_FOTO_NO_APTA + "la imagen está demasiado oscura. Busca más luz o evita la sombra."
)
MENSAJE_SOBREEXPUESTA: Final[str] = (
    PREFIJO_FOTO_NO_APTA + "la imagen está sobreexpuesta. Evita el sol directo sobre la lente."
)
MENSAJE_PLANA: Final[str] = (
    PREFIJO_FOTO_NO_APTA + "la imagen es plana o está completamente desenfocada."
)
MENSAJE_SIN_HOJA: Final[str] = PREFIJO_FOTO_NO_APTA + "no se reconoce una hoja en la foto."
MENSAJE_NO_CONCLUYENTE: Final[str] = (
    PREFIJO_FOTO_NO_APTA
    + "el resultado no es concluyente; la foto no muestra con claridad una hoja de trigo."
)


class FotoNoAptaError(ValueError):
    """La foto no sirve para una clasificación orientativa (no es una hoja clara)."""


def _proporcion_foliar(rgb: np.ndarray) -> float:
    """Fracción de píxeles con tono foliar, saturación y brillo suficientes (HSV)."""
    x = rgb.astype(np.float64) / 255.0
    r, g, b = x[..., 0], x[..., 1], x[..., 2]
    maximo = x.max(axis=-1)
    minimo = x.min(axis=-1)
    delta = maximo - minimo
    saturacion = np.divide(delta, maximo, out=np.zeros_like(maximo), where=maximo > 0)
    seguro = np.where(delta > 0, delta, 1.0)
    tono = np.where(
        maximo == r,
        ((g - b) / seguro) % 6.0,
        np.where(maximo == g, (b - r) / seguro + 2.0, (r - g) / seguro + 4.0),
    )
    tono = np.where(delta > 0, tono * 60.0, -1.0)
    bajo, alto = TONO_FOLIAR_GRADOS
    foliar = (
        (tono >= bajo) & (tono <= alto) & (saturacion >= SATURACION_MIN) & (maximo >= VALOR_MIN)
    )
    return float(foliar.mean())


def validar_calidad(imagen: Image.Image) -> None:
    """Lanza `FotoNoAptaError` si la foto no permite clasificar una hoja con claridad."""
    miniatura = imagen.convert("RGB")  # `convert` siempre devuelve una copia.
    try:
        miniatura.thumbnail((LADO_MINIATURA, LADO_MINIATURA))
        rgb = np.asarray(miniatura, dtype=np.uint8)
        luminancia = np.asarray(miniatura.convert("L"), dtype=np.float64)
    finally:
        miniatura.close()

    brillo = float(luminancia.mean())
    if brillo < BRILLO_MIN:
        raise FotoNoAptaError(MENSAJE_OSCURA)
    if brillo > BRILLO_MAX:
        raise FotoNoAptaError(MENSAJE_SOBREEXPUESTA)
    if float(luminancia.std()) < CONTRASTE_MIN:
        raise FotoNoAptaError(MENSAJE_PLANA)
    if _proporcion_foliar(rgb) < PROPORCION_FOLIAR_MIN:
        raise FotoNoAptaError(MENSAJE_SIN_HOJA)


def entropia_normalizada(probs: Sequence[float]) -> float:
    """Entropía de Shannon dividida por `ln(n)`: 0 = certeza total, 1 = uniforme."""
    if len(probs) < 2:
        return 0.0
    h = -sum(p * math.log(p) for p in probs if p > 0)
    return h / math.log(len(probs))


def evaluar_incertidumbre(probs: Sequence[float]) -> None:
    """Lanza `FotoNoAptaError` si la distribución es poco concluyente (casi aleatoria)."""
    if max(probs) < CONFIANZA_MIN or entropia_normalizada(probs) > ENTROPIA_NORMALIZADA_MAX:
        raise FotoNoAptaError(MENSAJE_NO_CONCLUYENTE)
