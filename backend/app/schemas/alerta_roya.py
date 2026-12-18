"""Alerta de roya amarilla a predios cercanos (emisión y anulación por el agrónomo asignado)."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

AVISO_ALERTA_CERCANA = (
    "Alerta orientativa: un agrónomo confirmó roya amarilla en un predio cercano. Inspeccione su "
    "cultivo; esta alerta no autoriza tratamientos sin validación profesional."
)

# Mismo conjunto que mobile/types/alertaRoya.ts (RADIOS_ALERTA_KM); la RPC acepta 1–20.
RadioAlertaKm = Literal[1, 2, 5, 10, 20]


class AlertaRoyaRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    alerta_id: UUID = Field(description="UUIDv4 generado en el cliente (idempotencia)")
    radio_km: RadioAlertaKm


class AlertaRoyaResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    predios_avisados: int = Field(ge=0)
    expira_at: datetime
    aviso: str = AVISO_ALERTA_CERCANA


class AnulacionAlertaResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    anulada_at: datetime
