"""Punto de entrada FastAPI."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import router as v1_router
from app.core.config import Settings, get_settings
from app.ml.classes import CLASES, MODELO_ARQUITECTURA
from app.ml.descarga import resolver_checkpoint
from app.ml.model import CheckpointInvalidoError, ModeloCargado, cargar_modelo
from app.schemas.health import HealthResponse
from app.services.supabase_gateway import SupabaseRepositorio, crear_cliente

logger = logging.getLogger("roya.api")


def _cargar_modelo_inicial(settings: Settings) -> ModeloCargado | None:
    """Carga única por contenedor. En producción (MODEL_REQUIRED) un fallo aborta el arranque."""
    torch.set_num_threads(settings.torch_threads)
    try:
        modelo = cargar_modelo(
            resolver_checkpoint(settings),
            settings.checkpoint_version,
            settings.checkpoint_sha256,
        )
    except CheckpointInvalidoError as exc:
        if settings.model_required:
            raise
        logger.warning("Modelo no cargado: %s", exc)
        return None
    logger.info("EfficientNetB0 %s cargado (sha256 %s)", modelo.checkpoint_version, modelo.sha256)
    return modelo


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    app.state.model = _cargar_modelo_inicial(settings)

    clave = settings.supabase_service_role_key.get_secret_value()
    cliente = (
        crear_cliente(settings.supabase_url, clave, settings.http_timeout_s)
        if settings.supabase_url and clave
        else None
    )
    app.state.repositorio = (
        SupabaseRepositorio(cliente, settings.storage_bucket, settings.supabase_anon_key)
        if cliente
        else None
    )
    try:
        yield
    finally:
        if cliente is not None:
            await cliente.aclose()
        app.state.model = None
        app.state.repositorio = None


settings = get_settings()

app = FastAPI(title=settings.app_name, version=settings.api_version, lifespan=lifespan)

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

app.include_router(v1_router)


@app.get("/health", response_model=HealthResponse, tags=["sistema"])
async def health(request: Request) -> HealthResponse:
    modelo: ModeloCargado | None = request.app.state.model
    return HealthResponse(
        status="ok",
        version=settings.api_version,
        model_loaded=modelo is not None,
        modelo_arquitectura=MODELO_ARQUITECTURA,
        checkpoint_version=modelo.checkpoint_version if modelo else None,
        clases=list(CLASES),
    )
