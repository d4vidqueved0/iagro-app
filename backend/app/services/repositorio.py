"""Contrato de acceso a datos de evidencias y predicciones (implementado sobre Supabase)."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol
from uuid import UUID


@dataclass(frozen=True)
class FotografiaInfo:
    id: UUID
    observacion_id: UUID
    predio_id: UUID
    dueno_id: UUID  # predios.user_id
    storage_path: str
    sha256_hash: str


@dataclass(frozen=True)
class PrediccionGuardada:
    id: UUID
    fotografia_id: UUID
    clase_predicha: str
    confianza: float
    distribucion_clases: dict[str, float]
    modelo_arquitectura: str
    checkpoint_version: str
    created_at: datetime


@dataclass(frozen=True)
class NuevaPrediccion:
    id: UUID
    fotografia_id: UUID
    clase_predicha: str
    confianza: float
    distribucion_clases: dict[str, float]
    modelo_arquitectura: str
    checkpoint_version: str


class RolEnPredio(StrEnum):
    """Relación del usuario con un predio (Fase 8, CLAUDE.md §5.8)."""

    DUENO = "dueno"
    AGRONOMO = "agronomo"  # perfil 'agronomo' + rol_en_predio 'agronomo', activo y aceptado


@dataclass(frozen=True)
class AccesoPredio:
    predio_id: UUID
    dueno_id: UUID
    rol: RolEnPredio


@dataclass(frozen=True)
class RecursoDePredio:
    """Observación o tratamiento: lo mínimo para autorizar por su predio."""

    id: UUID
    predio_id: UUID


class ErrorRpc(Exception):
    """La RPC de Postgres rechazó la operación (código SQLSTATE devuelto por PostgREST)."""

    def __init__(self, codigo: str, mensaje: str) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje


class ObjetoDemasiadoGrandeError(Exception):
    """El binario en Storage supera el tamaño máximo admitido."""


class RepositorioNoDisponibleError(Exception):
    """Supabase no respondió o respondió con un error inesperado."""


class RepositorioEvidencias(Protocol):
    async def obtener_fotografia(self, fotografia_id: UUID) -> FotografiaInfo | None: ...

    async def descargar_objeto(self, storage_path: str, max_bytes: int) -> bytes | None: ...

    async def buscar_prediccion(
        self, fotografia_id: UUID, checkpoint_version: str
    ) -> PrediccionGuardada | None: ...

    async def guardar_prediccion(self, prediccion: NuevaPrediccion) -> PrediccionGuardada: ...

    async def obtener_acceso(self, predio_id: UUID, usuario_id: UUID) -> AccesoPredio | None:
        """Rol del usuario en el predio; None si el predio no existe o no tiene acceso."""
        ...

    async def obtener_observacion(self, observacion_id: UUID) -> RecursoDePredio | None: ...

    async def obtener_tratamiento(self, tratamiento_id: UUID) -> RecursoDePredio | None: ...

    async def obtener_alerta_roya(self, alerta_id: UUID) -> RecursoDePredio | None:
        """Alerta de roya con su predio de ORIGEN como `predio_id`."""
        ...

    async def rpc_usuario(
        self, nombre: str, argumentos: dict[str, object], token: str
    ) -> list[dict[str, object]]:
        """Llama a una RPC con el JWT del usuario (RLS y auth.uid() aplican). Lanza ErrorRpc."""
        ...
