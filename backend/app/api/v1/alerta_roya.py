"""Alerta de roya amarilla a predios cercanos (CLAUDE.md §5.8, doble barrera).

FastAPI exige un agrónomo asignado al predio de origen (404/403) y luego la RPC corre con el JWT
del usuario, que vuelve a validar con auth.uid(), el dictamen `aceptada` y el radio.
"""

from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from app.api.v1.revision import (
    _ERRORES,
    Repo,
    Usuario,
    _autorizar_observacion,
    _no_encontrado,
    _rpc,
)
from app.core.autorizacion import autorizar_predio
from app.schemas.alerta_roya import AlertaRoyaRequest, AlertaRoyaResponse, AnulacionAlertaResponse
from app.services.repositorio import RepositorioNoDisponibleError

router = APIRouter(tags=["alerta de roya"])


@router.post(
    "/observaciones/{observacion_id}/alerta-roya",
    response_model=AlertaRoyaResponse,
    responses=_ERRORES,
    summary="Avisa a los predios cercanos de roya amarilla confirmada (solo agrónomo asignado)",
)
async def emitir_alerta(
    observacion_id: UUID, cuerpo: AlertaRoyaRequest, usuario: Usuario, repo: Repo
) -> AlertaRoyaResponse:
    try:
        await _autorizar_observacion(repo, observacion_id, usuario)
        fila = await _rpc(
            repo,
            "emitir_alerta_roya",
            {
                "p_id": str(cuerpo.alerta_id),
                "p_observacion_id": str(observacion_id),
                "p_radio_km": cuerpo.radio_km,
            },
            usuario,
        )
    except RepositorioNoDisponibleError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
    return AlertaRoyaResponse.model_validate(fila)


@router.post(
    "/alertas-roya/{alerta_id}/anulacion",
    response_model=AnulacionAlertaResponse,
    responses=_ERRORES,
    summary="Anula una alerta de roya emitida (solo el agrónomo que la emitió)",
)
async def anular_alerta(alerta_id: UUID, usuario: Usuario, repo: Repo) -> AnulacionAlertaResponse:
    try:
        alerta = await repo.obtener_alerta_roya(alerta_id)
        if alerta is None:
            raise _no_encontrado()
        await autorizar_predio(repo, usuario.id, alerta.predio_id, requiere_agronomo=True)
        fila = await _rpc(repo, "anular_alerta_roya", {"p_id": str(alerta_id)}, usuario)
    except RepositorioNoDisponibleError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
    return AnulacionAlertaResponse.model_validate(fila)
