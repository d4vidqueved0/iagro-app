"""Validación del JWT de Supabase Auth en cada petición protegida."""

from dataclasses import dataclass, field
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings

_bearer = HTTPBearer(auto_error=False, description="Access token JWT de Supabase Auth")

_ALGORITMOS_ASIMETRICOS = ["ES256", "RS256"]


@dataclass(frozen=True)
class UsuarioAutenticado:
    id: UUID
    # JWT original: se reenvía a las RPC para que Postgres valide con auth.uid() (Fase 8).
    token: str = field(default="", repr=False)


def _no_autorizado(detalle: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detalle,
        headers={"WWW-Authenticate": "Bearer"},
    )


@lru_cache
def _jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=3600)


def decodificar_token(token: str, settings: Settings) -> dict[str, object]:
    """Verifica firma, expiración y audiencia. Lanza jwt.PyJWTError si el token no es válido."""
    cabecera = jwt.get_unverified_header(token)
    alg = cabecera.get("alg")
    opciones = {"require": ["exp", "sub", "aud"]}
    if alg in _ALGORITMOS_ASIMETRICOS and settings.supabase_jwks_url:
        clave = _jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            clave.key,
            algorithms=[alg],
            audience=settings.supabase_jwt_audience,
            options=opciones,
        )
    secreto = settings.supabase_jwt_secret.get_secret_value()
    if alg == "HS256" and secreto:
        return jwt.decode(
            token,
            secreto,
            algorithms=["HS256"],
            audience=settings.supabase_jwt_audience,
            options=opciones,
        )
    raise jwt.InvalidAlgorithmError(f"Algoritmo de firma no admitido: {alg}")


def get_current_user(
    credenciales: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> UsuarioAutenticado:
    if credenciales is None or credenciales.scheme.lower() != "bearer":
        raise _no_autorizado("Falta el token de acceso")
    try:
        claims = decodificar_token(credenciales.credentials, settings)
    except jwt.ExpiredSignatureError as exc:
        raise _no_autorizado("Token expirado") from exc
    except jwt.PyJWTError as exc:
        raise _no_autorizado("Token inválido") from exc

    # Rechaza tokens anónimos (anon key) o de service_role: solo usuarios finales.
    if claims.get("role") != "authenticated":
        raise _no_autorizado("El token no corresponde a un usuario autenticado")
    try:
        return UsuarioAutenticado(id=UUID(str(claims["sub"])), token=credenciales.credentials)
    except ValueError as exc:
        raise _no_autorizado("Identificador de usuario inválido") from exc
