"""Autorización por recurso y rol (Fase 8, CLAUDE.md §5.8).

Primera barrera: responde 404 si el usuario no ve el predio (no revela que existe) y 403 si lo
ve pero no tiene el rol exigido. La RPC de Postgres vuelve a validar con el JWT del usuario.
"""

from uuid import UUID

from fastapi import HTTPException, status

from app.services.repositorio import AccesoPredio, RepositorioEvidencias, RolEnPredio


async def autorizar_predio(
    repo: RepositorioEvidencias,
    usuario_id: UUID,
    predio_id: UUID,
    *,
    requiere_agronomo: bool = False,
) -> AccesoPredio:
    acceso = await repo.obtener_acceso(predio_id, usuario_id)
    if acceso is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurso no encontrado")
    if requiere_agronomo and acceso.rol is not RolEnPredio.AGRONOMO:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un agrónomo asignado al predio puede realizar esta acción",
        )
    return acceso
