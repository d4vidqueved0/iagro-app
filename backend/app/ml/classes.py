"""Mapeo índice → clase del clasificador. Fuente única de verdad del orden de las 5 clases.

El índice i de la salida del modelo corresponde a CLASES[i] (identificador estable usado en la
API, SQLite y Supabase) y a CLASES_ENTRENAMIENTO[i] (nombre con el que se entrenó, orden
alfabético de `ImageFolder`). Si el checkpoint trae su lista `clases` o `class_to_idx`, la carga
verifica que coincida EXACTAMENTE con CLASES_ENTRENAMIENTO y aborta si difiere.

Checkpoint confirmado: `effb0-2026-11-11-e11` (ver weights/README.md).
Si cambian las clases, actualizar también el CHECK de `predicciones_ia.clase_predicha` en
Supabase y `mobile/types/inferencia.ts`.
"""

from typing import Final

CLASES: Final[tuple[str, ...]] = (
    "roya_parda",
    "sano",
    "carbon_volador",
    "septoria",
    "roya_amarilla",
)

CLASES_ENTRENAMIENTO: Final[tuple[str, ...]] = (
    "Brown rust",
    "Healthy",
    "Loose Smut",
    "Septoria",
    "Yellow rust",
)

NUM_CLASES: Final[int] = len(CLASES)

MODELO_ARQUITECTURA: Final[str] = "EfficientNetB0"

AVISO_ORIENTATIVO: Final[str] = (
    "Resultado exclusivamente orientativo y preventivo. No constituye un diagnóstico "
    "agronómico ni justifica por sí solo la aplicación de tratamientos fitosanitarios. "
    "Requiere validación de un profesional agronómico."
)

assert NUM_CLASES == 5, "El clasificador debe tener exactamente 5 clases"
assert len(set(CLASES)) == NUM_CLASES, "Las clases no pueden repetirse"
assert len(CLASES_ENTRENAMIENTO) == NUM_CLASES, "Falta el nombre de entrenamiento de una clase"
