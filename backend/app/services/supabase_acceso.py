"""Acceso por rol y RPC con el JWT del usuario sobre PostgREST (Fase 8, CLAUDE.md §5.8).

- `obtener_acceso` lee con service_role (omite RLS) la relación del usuario con el predio. El
  endpoint decide con ese dato y responde 403 explícito; después la RPC vuelve a validar.
- `rpc_usuario` envía el JWT del propio usuario, no la service_role: dentro de Postgres
  `auth.uid()` y RLS aplican de nuevo (doble barrera).
"""

from typing import Protocol, cast
from uuid import UUID

import httpx

from app.services.repositorio import (
    AccesoPredio,
    ErrorRpc,
    RecursoDePredio,
    RepositorioNoDisponibleError,
    RolEnPredio,
)


class _ConCliente(Protocol):
    _c: httpx.AsyncClient
    _apikey_usuario: str

    async def _get_json(self, ruta: str, params: dict[str, str]) -> list[dict[str, object]]: ...

    async def _rol_global(self, usuario_id: UUID) -> str | None: ...


def _a_recurso(filas: list[dict[str, object]]) -> RecursoDePredio | None:
    if not filas:
        return None
    return RecursoDePredio(id=UUID(str(filas[0]["id"])), predio_id=UUID(str(filas[0]["predio_id"])))


class AccesoSupabaseMixin:
    async def _rol_global(self: _ConCliente, usuario_id: UUID) -> str | None:
        perfiles = await self._get_json(
            "/rest/v1/perfiles", {"usuario_id": f"eq.{usuario_id}", "select": "rol", "limit": "1"}
        )
        return str(perfiles[0]["rol"]) if perfiles else None

    async def obtener_acceso(
        self: _ConCliente, predio_id: UUID, usuario_id: UUID
    ) -> AccesoPredio | None:
        predios = await self._get_json(
            "/rest/v1/predios", {"id": f"eq.{predio_id}", "select": "id,user_id", "limit": "1"}
        )
        if not predios:
            return None
        dueno = UUID(str(predios[0]["user_id"]))
        if dueno == usuario_id:
            # Solo el agricultor tiene predios propios: los de una cuenta que pasó a agrónomo
            # (o admin) quedan ocultos, como en private.es_dueno_predio (20261217000001).
            if await self._rol_global(usuario_id) != "agricultor":
                return None
            return AccesoPredio(predio_id=predio_id, dueno_id=dueno, rol=RolEnPredio.DUENO)

        asignaciones = await self._get_json(
            "/rest/v1/predio_profesionales",
            {
                "predio_id": f"eq.{predio_id}",
                "usuario_id": f"eq.{usuario_id}",
                "activo": "is.true",
                "aceptado_at": "not.is.null",
                "select": "rol_en_predio",
                "limit": "1",
            },
        )
        if not asignaciones:
            return None
        # Solo un perfil 'agronomo' tiene acceso profesional (como private.es_profesional_predio).
        if await self._rol_global(usuario_id) != "agronomo":
            return None
        # Toda asignación es 'agronomo' (rol único desde 20261126000001); cualquier otro valor no
        # da acceso profesional.
        if asignaciones[0]["rol_en_predio"] != "agronomo":
            return None
        return AccesoPredio(predio_id=predio_id, dueno_id=dueno, rol=RolEnPredio.AGRONOMO)

    async def obtener_observacion(
        self: _ConCliente, observacion_id: UUID
    ) -> RecursoDePredio | None:
        return _a_recurso(
            await self._get_json(
                "/rest/v1/observaciones",
                {"id": f"eq.{observacion_id}", "select": "id,predio_id", "limit": "1"},
            )
        )

    async def obtener_tratamiento(
        self: _ConCliente, tratamiento_id: UUID
    ) -> RecursoDePredio | None:
        return _a_recurso(
            await self._get_json(
                "/rest/v1/tratamientos",
                {"id": f"eq.{tratamiento_id}", "select": "id,predio_id", "limit": "1"},
            )
        )

    async def obtener_alerta_roya(
        self: _ConCliente, alerta_id: UUID
    ) -> RecursoDePredio | None:
        return _a_recurso(
            await self._get_json(
                "/rest/v1/alertas_roya",
                {"id": f"eq.{alerta_id}", "select": "id,predio_id:predio_origen_id", "limit": "1"},
            )
        )

    async def rpc_usuario(
        self: _ConCliente, nombre: str, argumentos: dict[str, object], token: str
    ) -> list[dict[str, object]]:
        if not self._apikey_usuario:
            raise RepositorioNoDisponibleError("SUPABASE_ANON_KEY no está configurada")
        try:
            r = await self._c.post(
                f"/rest/v1/rpc/{nombre}",
                json=argumentos,
                headers={"apikey": self._apikey_usuario, "Authorization": f"Bearer {token}"},
            )
        except httpx.HTTPError as exc:
            raise RepositorioNoDisponibleError(str(exc)) from exc
        if r.status_code in (200, 201):
            datos = r.json()
            return cast(list[dict[str, object]], datos if isinstance(datos, list) else [datos])
        try:
            cuerpo = cast(dict[str, object], r.json())
        except ValueError:
            cuerpo = {}
        codigo = str(cuerpo.get("code", ""))
        # Un SQLSTATE de la RPC es una decisión de negocio; el resto, una falla de servicio.
        if len(codigo) == 5 and not codigo.startswith("PGRST"):
            raise ErrorRpc(codigo, str(cuerpo.get("message", "Operación rechazada")))
        raise RepositorioNoDisponibleError(f"RPC {nombre} → HTTP {r.status_code} {codigo}")
