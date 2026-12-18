"""Dictamen profesional y prescripción de tratamientos (Fase 8, SPEC.md R8–R9)."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

AVISO_DICTAMEN = (
    "La predicción de la IA es preliminar y no autoriza tratamientos. Solo el dictamen de un "
    "agrónomo asignado al predio habilita una prescripción con productos SAG vigentes."
)

EstadoDictamen = Literal["requiere_antecedentes", "aceptada", "rechazada"]
EstadoTratamiento = Literal["historico", "prescrito", "aplicado", "anulado"]


class DictamenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    estado_revision: EstadoDictamen
    comentario_agronomo: str | None = Field(
        default=None,
        max_length=2000,
        description="Obligatorio en 'requiere_antecedentes' y 'rechazada'",
    )


class DictamenResponse(BaseModel):
    observacion_id: UUID
    predio_id: UUID
    estado_revision: str
    comentario_agronomo: str | None
    revisado_por: UUID
    fecha_revision: datetime
    aviso: str = AVISO_DICTAMEN


class PrescripcionRequest(BaseModel):
    """Solo identificadores y la dosis: la copia fija de la etiqueta la hace el servidor."""

    model_config = ConfigDict(extra="forbid")

    id: UUID = Field(description="UUIDv4 generado en el cliente (idempotencia)")
    observacion_id: UUID
    plaguicida_sag_id: UUID
    dosis_prescrita: str = Field(min_length=1, max_length=200)
    notas: str | None = Field(default=None, max_length=2000)


class AnulacionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motivo: str = Field(min_length=1, max_length=500)


class TratamientoResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    predio_id: UUID
    observacion_id: UUID | None
    subparcela_id: UUID | None = None
    estado: EstadoTratamiento
    agronomo_id: UUID | None
    plaguicida_sag_id: UUID | None
    fecha_prescripcion: datetime | None
    dosis_prescrita: str | None
    numero_registro_sag_snap: str | None
    nombre_comercial_snap: str | None
    ingrediente_activo_snap: str | None
    dosis_etiqueta_snap: str | None
    periodo_carencia_dias_snap: int | None
    tiempo_reingreso_horas_snap: int | None
    fecha_aplicacion: date | None
    fecha_fin_carencia: date | None = None
    notas: str | None = None
    motivo_anulacion: str | None = None
    aviso: str = AVISO_DICTAMEN
