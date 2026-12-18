"""Dictamen de observaciones y prescripción de tratamientos (Fase 8, CLAUDE.md §5.8).

Doble barrera: `autorizar_predio` exige un agrónomo asignado, activo y aceptado (404 si no ve el
predio, 403 si lo ve sin ese rol) y luego la RPC corre con el JWT del usuario, de modo que
Postgres vuelve a validar con auth.uid(). Nunca se prescribe a partir de `predicciones_ia`.
"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_repositorio
from app.core.autorizacion import autorizar_predio
from app.core.security import UsuarioAutenticado, get_current_user
from app.schemas.predict import ErrorResponse
from app.schemas.revision import (
    AnulacionRequest,
    DictamenRequest,
    DictamenResponse,
    PrescripcionRequest,
    TratamientoResponse,
)
from app.services.repositorio import ErrorRpc, RepositorioEvidencias, RepositorioNoDisponibleError

router = APIRouter(tags=["revision profesional"])

_ERRORES: dict[int | str, dict[str, object]] = {
    401: {"model": ErrorResponse, "description": "JWT ausente, inválido o expirado"},
    403: {"model": ErrorResponse, "description": "No es un agrónomo asignado al predio"},
    404: {"model": ErrorResponse, "description": "Recurso inexistente o no visible"},
    409: {"model": ErrorResponse, "description": "Conflicto de negocio (vigencia SAG, estado)"},
    422: {"model": ErrorResponse, "description": "Datos inválidos"},
    502: {"model": ErrorResponse, "description": "Error al consultar Supabase"},
}

# SQLSTATE de las RPC → HTTP (supabase/migrations/20261123000004_*.sql).
_CODIGOS_RPC = {
    "42501": status.HTTP_403_FORBIDDEN,
    "P0002": status.HTTP_404_NOT_FOUND,
    "22023": status.HTTP_422_UNPROCESSABLE_CONTENT,
    "RY409": status.HTTP_409_CONFLICT,
}

Usuario = Annotated[UsuarioAutenticado, Depends(get_current_user)]
Repo = Annotated[RepositorioEvidencias, Depends(get_repositorio)]


def _no_encontrado() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurso no encontrado")


async def _rpc(
    repo: RepositorioEvidencias, nombre: str, args: dict[str, object], usuario: UsuarioAutenticado
) -> dict[str, object]:
    try:
        filas = await repo.rpc_usuario(nombre, args, usuario.token)
    except ErrorRpc as exc:
        codigo = _CODIGOS_RPC.get(exc.codigo, status.HTTP_422_UNPROCESSABLE_CONTENT)
        raise HTTPException(status_code=codigo, detail=exc.mensaje) from exc
    if not filas:
        raise _no_encontrado()
    return filas[0]


async def _autorizar_observacion(
    repo: RepositorioEvidencias, observacion_id: UUID, usuario: UsuarioAutenticado
) -> None:
    obs = await repo.obtener_observacion(observacion_id)
    if obs is None:
        raise _no_encontrado()
    await autorizar_predio(repo, usuario.id, obs.predio_id, requiere_agronomo=True)


@router.post(
    "/observaciones/{observacion_id}/dictamen",
    response_model=DictamenResponse,
    responses=_ERRORES,
    summary="Dictamen profesional de una observación (solo agrónomo asignado)",
)
async def dictaminar(
    observacion_id: UUID, cuerpo: DictamenRequest, usuario: Usuario, repo: Repo
) -> DictamenResponse:
    try:
        await _autorizar_observacion(repo, observacion_id, usuario)
        fila = await _rpc(
            repo,
            "dictaminar_observacion",
            {
                "p_observacion_id": str(observacion_id),
                "p_estado": cuerpo.estado_revision,
                "p_comentario": cuerpo.comentario_agronomo,
            },
            usuario,
        )
    except RepositorioNoDisponibleError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
    return DictamenResponse.model_validate({**fila, "observacion_id": fila["id"]})


@router.post(
    "/tratamientos/prescripciones",
    response_model=TratamientoResponse,
    responses=_ERRORES,
    summary="Prescripción con un producto SAG vigente (idempotente por id de cliente)",
)
async def prescribir(
    cuerpo: PrescripcionRequest, usuario: Usuario, repo: Repo
) -> TratamientoResponse:
    try:
        await _autorizar_observacion(repo, cuerpo.observacion_id, usuario)
        fila = await _rpc(
            repo,
            "prescribir_tratamiento",
            {
                "p_id": str(cuerpo.id),
                "p_observacion_id": str(cuerpo.observacion_id),
                "p_plaguicida_sag_id": str(cuerpo.plaguicida_sag_id),
                "p_dosis_prescrita": cuerpo.dosis_prescrita,
                "p_notas": cuerpo.notas,
            },
            usuario,
        )
    except RepositorioNoDisponibleError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
    return TratamientoResponse.model_validate(fila)


@router.post(
    "/tratamientos/{tratamiento_id}/anulacion",
    response_model=TratamientoResponse,
    responses=_ERRORES,
    summary="Anula una prescripción aún no aplicada (solo agrónomo asignado)",
)
async def anular(
    tratamiento_id: UUID, cuerpo: AnulacionRequest, usuario: Usuario, repo: Repo
) -> TratamientoResponse:
    try:
        tratamiento = await repo.obtener_tratamiento(tratamiento_id)
        if tratamiento is None:
            raise _no_encontrado()
        await autorizar_predio(repo, usuario.id, tratamiento.predio_id, requiere_agronomo=True)
        fila = await _rpc(
            repo,
            "anular_prescripcion",
            {"p_tratamiento_id": str(tratamiento_id), "p_motivo": cuerpo.motivo},
            usuario,
        )
    except RepositorioNoDisponibleError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
    return TratamientoResponse.model_validate(fila)
