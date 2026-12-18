"""Dependencias compartidas por los endpoints (sobrescribibles en pruebas)."""

from fastapi import HTTPException, Request, status

from app.ml.model import ModeloCargado
from app.services.repositorio import RepositorioEvidencias


def get_modelo(request: Request) -> ModeloCargado:
    modelo: ModeloCargado | None = request.app.state.model
    if modelo is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Modelo de clasificación no disponible",
        )
    return modelo


def get_repositorio(request: Request) -> RepositorioEvidencias:
    repo: RepositorioEvidencias | None = request.app.state.repositorio
    if repo is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Conexión con Supabase no configurada",
        )
    return repo
