from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fotografia_id: UUID = Field(description="Fotografía ya sincronizada en Supabase Storage")


class ProbabilidadClase(BaseModel):
    clase: str
    probabilidad: float = Field(ge=0, le=1)


class PredictResponse(BaseModel):
    prediccion_id: UUID
    fotografia_id: UUID
    clase_predicha: str
    confianza: float = Field(ge=0, le=1)
    distribucion: list[ProbabilidadClase] = Field(
        min_length=5, max_length=5, description="Las 5 clases en el orden fijo del modelo"
    )
    modelo_arquitectura: Literal["EfficientNetB0"]
    checkpoint_version: str
    aviso: str = Field(description="Aviso obligatorio: resultado orientativo, no diagnóstico")
    desde_cache: bool = Field(description="True si se devolvió una predicción ya registrada")
    created_at: datetime


class ErrorResponse(BaseModel):
    detail: str
