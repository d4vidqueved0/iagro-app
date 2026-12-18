"""Implementación de RepositorioEvidencias sobre PostgREST y Storage de Supabase (service_role).

La llave service_role omite RLS: el endpoint DEBE comparar `FotografiaInfo.dueno_id` con el
usuario del JWT antes de descargar el binario o registrar resultados.
"""

from datetime import datetime
from typing import cast
from urllib.parse import quote
from uuid import UUID

import httpx

from app.services.repositorio import (
    FotografiaInfo,
    NuevaPrediccion,
    ObjetoDemasiadoGrandeError,
    PrediccionGuardada,
    RepositorioNoDisponibleError,
)
from app.services.supabase_acceso import AccesoSupabaseMixin

_SELECT_FOTO = (
    "id,storage_path,sha256_hash,observacion_id,"
    "observaciones!inner(predio_id,predios!inner(user_id))"
)
_COLUMNAS_PREDICCION = (
    "id,fotografia_id,clase_predicha,confianza,distribucion_clases,"
    "modelo_arquitectura,checkpoint_version,created_at"
)


def crear_cliente(supabase_url: str, service_role_key: str, timeout_s: float) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=supabase_url.rstrip("/"),
        headers={"apikey": service_role_key, "Authorization": f"Bearer {service_role_key}"},
        timeout=timeout_s,
    )


def _a_prediccion(fila: dict[str, object]) -> PrediccionGuardada:
    distribucion = cast(dict[str, object], fila["distribucion_clases"])
    return PrediccionGuardada(
        id=UUID(str(fila["id"])),
        fotografia_id=UUID(str(fila["fotografia_id"])),
        clase_predicha=str(fila["clase_predicha"]),
        confianza=float(str(fila["confianza"])),
        distribucion_clases={k: float(str(v)) for k, v in distribucion.items()},
        modelo_arquitectura=str(fila["modelo_arquitectura"]),
        checkpoint_version=str(fila["checkpoint_version"]),
        created_at=datetime.fromisoformat(str(fila["created_at"])),
    )


class SupabaseRepositorio(AccesoSupabaseMixin):
    def __init__(self, cliente: httpx.AsyncClient, bucket: str, apikey_usuario: str = "") -> None:
        self._c = cliente
        self._bucket = bucket
        # Llave pública (anon/publishable) para las RPC con el JWT del usuario. Nunca la
        # service_role: la segunda barrera exige que Postgres vea al usuario, no al backend.
        self._apikey_usuario = apikey_usuario

    async def _get_json(self, ruta: str, params: dict[str, str]) -> list[dict[str, object]]:
        try:
            r = await self._c.get(ruta, params=params)
        except httpx.HTTPError as exc:
            raise RepositorioNoDisponibleError(str(exc)) from exc
        if r.status_code != 200:
            raise RepositorioNoDisponibleError(f"GET {ruta} → HTTP {r.status_code}")
        return cast(list[dict[str, object]], r.json())

    async def obtener_fotografia(self, fotografia_id: UUID) -> FotografiaInfo | None:
        filas = await self._get_json(
            "/rest/v1/fotografias",
            {"id": f"eq.{fotografia_id}", "select": _SELECT_FOTO, "limit": "1"},
        )
        if not filas:
            return None
        f = filas[0]
        obs = cast(dict[str, object], f["observaciones"])
        predio = cast(dict[str, object], obs["predios"])
        return FotografiaInfo(
            id=UUID(str(f["id"])),
            observacion_id=UUID(str(f["observacion_id"])),
            predio_id=UUID(str(obs["predio_id"])),
            dueno_id=UUID(str(predio["user_id"])),
            storage_path=str(f["storage_path"]),
            sha256_hash=str(f["sha256_hash"]),
        )

    async def descargar_objeto(self, storage_path: str, max_bytes: int) -> bytes | None:
        ruta = f"/storage/v1/object/{self._bucket}/{quote(storage_path, safe='/')}"
        try:
            async with self._c.stream("GET", ruta) as r:
                if r.status_code in (400, 404):  # Storage responde 400 para objetos inexistentes
                    return None
                if r.status_code != 200:
                    raise RepositorioNoDisponibleError(f"Storage → HTTP {r.status_code}")
                datos = bytearray()
                async for bloque in r.aiter_bytes():
                    datos.extend(bloque)
                    if len(datos) > max_bytes:
                        raise ObjetoDemasiadoGrandeError(storage_path)
                return bytes(datos)
        except httpx.HTTPError as exc:
            raise RepositorioNoDisponibleError(str(exc)) from exc

    async def buscar_prediccion(
        self, fotografia_id: UUID, checkpoint_version: str
    ) -> PrediccionGuardada | None:
        filas = await self._get_json(
            "/rest/v1/predicciones_ia",
            {
                "fotografia_id": f"eq.{fotografia_id}",
                "checkpoint_version": f"eq.{checkpoint_version}",
                "select": _COLUMNAS_PREDICCION,
                "limit": "1",
            },
        )
        return _a_prediccion(filas[0]) if filas else None

    async def guardar_prediccion(self, prediccion: NuevaPrediccion) -> PrediccionGuardada:
        """Inserción idempotente por (fotografia_id, checkpoint_version)."""
        cuerpo = {
            "id": str(prediccion.id),
            "fotografia_id": str(prediccion.fotografia_id),
            "clase_predicha": prediccion.clase_predicha,
            "confianza": prediccion.confianza,
            "distribucion_clases": prediccion.distribucion_clases,
            "modelo_arquitectura": prediccion.modelo_arquitectura,
            "checkpoint_version": prediccion.checkpoint_version,
        }
        try:
            r = await self._c.post(
                "/rest/v1/predicciones_ia",
                params={
                    "on_conflict": "fotografia_id,checkpoint_version",
                    "select": _COLUMNAS_PREDICCION,
                },
                json=cuerpo,
                headers={"Prefer": "resolution=ignore-duplicates,return=representation"},
            )
        except httpx.HTTPError as exc:
            raise RepositorioNoDisponibleError(str(exc)) from exc
        if r.status_code not in (200, 201):
            raise RepositorioNoDisponibleError(f"POST predicciones_ia → HTTP {r.status_code}")
        filas = cast(list[dict[str, object]], r.json())
        if filas:
            return _a_prediccion(filas[0])
        # Otra petición registró la misma predicción en paralelo: se devuelve la existente.
        existente = await self.buscar_prediccion(
            prediccion.fotografia_id, prediccion.checkpoint_version
        )
        if existente is None:
            raise RepositorioNoDisponibleError("Conflicto sin fila existente en predicciones_ia")
        return existente
