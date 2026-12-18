"""POST /v1/predict — clasificación visual ORIENTATIVA de roya amarilla (no es diagnóstico)."""

import hashlib
import hmac
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool

from app.api.deps import get_modelo, get_repositorio
from app.core.config import Settings, get_settings
from app.core.security import UsuarioAutenticado, get_current_user
from app.ml.calidad import FotoNoAptaError, evaluar_incertidumbre, validar_calidad
from app.ml.classes import AVISO_ORIENTATIVO, CLASES, MODELO_ARQUITECTURA
from app.ml.model import ModeloCargado, predecir
from app.ml.transforms import ImagenInvalidaError, decodificar_imagen
from app.schemas.predict import ErrorResponse, PredictRequest, PredictResponse, ProbabilidadClase
from app.services.repositorio import (
    FotografiaInfo,
    NuevaPrediccion,
    ObjetoDemasiadoGrandeError,
    PrediccionGuardada,
    RepositorioEvidencias,
    RepositorioNoDisponibleError,
)

router = APIRouter(tags=["inferencia"])

_ERRORES: dict[int | str, dict[str, object]] = {
    401: {"model": ErrorResponse, "description": "JWT ausente, inválido o expirado"},
    403: {"model": ErrorResponse, "description": "Sin acceso al predio de la fotografía"},
    404: {"model": ErrorResponse, "description": "Fotografía o binario inexistente"},
    413: {"model": ErrorResponse, "description": "Imagen demasiado grande"},
    422: {
        "model": ErrorResponse,
        "description": (
            "Imagen corrupta, no admitida o hash distinto; o foto no apta (`detail` empieza con "
            "«Foto no apta: »): oscura, sobreexpuesta, plana, sin hoja visible o resultado no "
            "concluyente. En ese caso no se guarda ninguna predicción."
        ),
    },
    502: {"model": ErrorResponse, "description": "Error al consultar Supabase"},
    503: {"model": ErrorResponse, "description": "Modelo no cargado"},
}


def _error(codigo: int, detalle: str) -> HTTPException:
    return HTTPException(status_code=codigo, detail=detalle)


async def _autorizar(
    repo: RepositorioEvidencias, foto: FotografiaInfo | None, usuario: UsuarioAutenticado
) -> FotografiaInfo:
    if foto is None:
        raise _error(status.HTTP_404_NOT_FOUND, "Fotografía no encontrada")
    # El dueño (solo si es agricultor) o un agrónomo asignado, activo y aceptado (Fase 8).
    if await repo.obtener_acceso(foto.predio_id, usuario.id) is None:
        raise _error(status.HTTP_403_FORBIDDEN, "Sin autorización sobre el predio de la fotografía")
    # Defensa en profundidad: la ruta debe seguir {user_id}/{predio_id}/{observacion_id}/...
    partes = foto.storage_path.split("/")
    esperado = [str(foto.dueno_id), str(foto.predio_id), str(foto.observacion_id)]
    if len(partes) != 4 or partes[:3] != esperado:
        raise _error(status.HTTP_403_FORBIDDEN, "Ruta de almacenamiento inconsistente")
    return foto


def _respuesta(p: PrediccionGuardada, desde_cache: bool) -> PredictResponse:
    return PredictResponse(
        prediccion_id=p.id,
        fotografia_id=p.fotografia_id,
        clase_predicha=p.clase_predicha,
        confianza=p.confianza,
        distribucion=[
            ProbabilidadClase(clase=c, probabilidad=p.distribucion_clases.get(c, 0.0))
            for c in CLASES
        ],
        modelo_arquitectura="EfficientNetB0",
        checkpoint_version=p.checkpoint_version,
        aviso=AVISO_ORIENTATIVO,
        desde_cache=desde_cache,
        created_at=p.created_at,
    )


@router.post(
    "/predict",
    response_model=PredictResponse,
    responses=_ERRORES,
    summary="Clasificación visual orientativa (5 clases) de una fotografía sincronizada",
)
async def predict(
    cuerpo: PredictRequest,
    usuario: Annotated[UsuarioAutenticado, Depends(get_current_user)],
    modelo: Annotated[ModeloCargado, Depends(get_modelo)],
    repo: Annotated[RepositorioEvidencias, Depends(get_repositorio)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PredictResponse:
    try:
        foto = await _autorizar(repo, await repo.obtener_fotografia(cuerpo.fotografia_id), usuario)

        previa = await repo.buscar_prediccion(foto.id, modelo.checkpoint_version)
        if previa is not None:
            return _respuesta(previa, desde_cache=True)

        datos = await repo.descargar_objeto(foto.storage_path, settings.max_image_bytes)
        if datos is None:
            raise _error(status.HTTP_404_NOT_FOUND, "Binario de la fotografía no disponible")
        if not hmac.compare_digest(hashlib.sha256(datos).hexdigest(), foto.sha256_hash):
            raise _error(status.HTTP_422_UNPROCESSABLE_CONTENT, "El hash SHA-256 no coincide")

        imagen = decodificar_imagen(datos, settings.max_image_pixels)
        try:
            # Antes de inferir: descarta fotos oscuras, quemadas, planas o sin gama foliar.
            await run_in_threadpool(validar_calidad, imagen)
            probs = await run_in_threadpool(predecir, modelo.modelo, imagen)
        finally:
            imagen.close()
        # Después: una distribución casi uniforme no se guarda en `predicciones_ia`.
        evaluar_incertidumbre(probs)

        idx = max(range(len(probs)), key=probs.__getitem__)
        guardada = await repo.guardar_prediccion(
            NuevaPrediccion(
                id=uuid4(),
                fotografia_id=foto.id,
                clase_predicha=CLASES[idx],
                confianza=round(probs[idx], 4),
                distribucion_clases={c: round(p, 6) for c, p in zip(CLASES, probs, strict=True)},
                modelo_arquitectura=MODELO_ARQUITECTURA,
                checkpoint_version=modelo.checkpoint_version,
            )
        )
        return _respuesta(guardada, desde_cache=False)
    except ObjetoDemasiadoGrandeError as exc:
        raise _error(status.HTTP_413_CONTENT_TOO_LARGE, "Imagen demasiado grande") from exc
    except FotoNoAptaError as exc:
        raise _error(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    except ImagenInvalidaError as exc:
        raise _error(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    except RepositorioNoDisponibleError as exc:
        raise _error(status.HTTP_502_BAD_GATEWAY, "Error al consultar Supabase") from exc
