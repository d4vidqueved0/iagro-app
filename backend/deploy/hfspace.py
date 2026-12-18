"""Sube el checkpoint al repositorio PRIVADO de Hugging Face (y, con PRO, publica un Space).

AVISO (2026-11): Hugging Face ya no permite Spaces Docker en el hardware gratuito `cpu-basic`
sin suscripción PRO (crear el Space responde HTTP 402). La API se aloja en Render (ver README) y
Hugging Face queda solo como almacén privado del checkpoint. Para subir un checkpoint nuevo y
obtener la revisión que se configura en Render (`HF_MODEL_REVISION`):
    .venv\\Scripts\\python deploy\\hfspace.py --solo-modelo

Uso completo (requiere PRO; desde backend/, con `hf auth login` hecho con un token de ESCRITURA):
    .venv\\Scripts\\python deploy\\hfspace.py

Qué hace:
1. Sube el checkpoint a un repositorio de MODELO PRIVADO (solo si cambió su SHA-256) y fija esa
   revisión exacta (HF_MODEL_REVISION).
2. Crea o actualiza el SPACE PÚBLICO con el código del backend y el Dockerfile. No sube el .pth
   ni el .env: el Space descarga el checkpoint al arrancar con un token de solo lectura.
3. Configura variables públicas (incluida SUPABASE_ANON_KEY) y el secreto
   SUPABASE_SERVICE_ROLE_KEY (leído de backend/.env,
   nunca impreso). El secreto HF_TOKEN (lectura del modelo privado) se toma de la variable de
   entorno ROYA_HF_TOKEN_LECTURA si existe; si no, lo pegas tú en la configuración del Space.
4. Espera a que el Space esté en ejecución y comprueba /health.

Costo: $0. El hardware "cpu-basic" de Spaces es gratuito; se suspende tras ~48 h sin uso y se
reactiva con la siguiente petición (1-2 min).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from huggingface_hub import HfApi
from huggingface_hub.utils import HfHubHTTPError

BACKEND = Path(__file__).resolve().parents[1]
CHECKPOINT_FILE = "efficientnetb0_mejor.pth"
# Único directorio escribible garantizado dentro del contenedor del Space (no es un temporal local).
CACHE_HF = "/tmp/hf"  # noqa: S108

README_SPACE = """---
title: Roya Trigo API
emoji: 🌾
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 8080
pinned: false
short_description: Clasificación orientativa de enfermedades foliares del trigo
---

API FastAPI de clasificación **orientativa** (EfficientNetB0, CPU) para la app de registro
fitosanitario. Requiere el JWT de Supabase de un usuario autenticado; no es un diagnóstico
agronómico. El modelo se descarga de un repositorio privado al arrancar.

- `GET /health`: estado del servicio y del modelo.
- `POST /v1/predict`: clasificación de una fotografía sincronizada (requiere `Authorization`).
"""


def leer_env(nombre: str) -> str:
    for linea in (BACKEND / ".env").read_text(encoding="utf-8").splitlines():
        if linea.startswith(f"{nombre}="):
            return linea.split("=", 1)[1].strip().strip('"')
    return ""


def sha256(ruta: Path) -> str:
    h = hashlib.sha256()
    with ruta.open("rb") as f:
        for bloque in iter(lambda: f.read(1024 * 1024), b""):
            h.update(bloque)
    return h.hexdigest()


def sha_remoto(api: HfApi, repo: str, archivo: str) -> str | None:
    try:
        info = api.get_paths_info(repo, [archivo], repo_type="model", expand=True)
    except HfHubHTTPError:
        return None
    for item in info:
        lfs = getattr(item, "lfs", None)
        if lfs is not None:
            return str(lfs.sha256)
    return None


def preparar_space(destino: Path) -> None:
    """Carpeta con exactamente lo que el Space necesita para construir la imagen."""
    for nombre in ("Dockerfile", "requirements.txt", "requirements-ml.txt"):
        shutil.copy2(BACKEND / nombre, destino / nombre)
    shutil.copytree(
        BACKEND / "app", destino / "app", ignore=shutil.ignore_patterns("__pycache__", "*.pyc")
    )
    # El Dockerfile copia weights/: en el Space va vacío (el checkpoint se descarga).
    (destino / "weights").mkdir()
    (destino / "weights" / ".gitkeep").write_text("", encoding="utf-8")
    (destino / "README.md").write_text(README_SPACE, encoding="utf-8")


def esperar(api: HfApi, space: str, url: str, limite_s: int) -> None:
    inicio = time.monotonic()
    etapa = ""
    while time.monotonic() - inicio < limite_s:
        etapa = api.get_space_runtime(space).stage
        print(f"   estado del Space: {etapa}")
        if etapa == "RUNNING":
            break
        if etapa in {"BUILD_ERROR", "RUNTIME_ERROR", "CONFIG_ERROR", "NO_APP_FILE"}:
            sys.exit(f"El Space falló ({etapa}). Revisa los registros en la página del Space.")
        time.sleep(20)
    else:
        sys.exit(f"El Space no quedó en ejecución en {limite_s} s (último estado: {etapa}).")
    with urllib.request.urlopen(f"{url}/health", timeout=120) as r:  # noqa: S310 (URL propia)
        salud = json.loads(r.read())
    print(
        f"== /health: model_loaded={salud['model_loaded']} checkpoint={salud['checkpoint_version']}"
    )  # noqa: E501
    if not salud["model_loaded"]:
        sys.exit("El modelo no cargó: revisa el secreto HF_TOKEN y los registros del Space.")


def main() -> None:
    # La consola de Windows (cp1252) no imprime "→" ni emojis: que un print no corte el script.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    p.add_argument("--space", default="roya-trigo-api")
    p.add_argument("--modelo", default="roya-trigo-modelo")
    p.add_argument("--esperar", type=int, default=1800, help="segundos máximos de espera del build")
    p.add_argument(
        "--solo-modelo",
        action="store_true",
        help="solo sube el checkpoint al repositorio privado e imprime HF_MODEL_REVISION",
    )
    args = p.parse_args()

    checkpoint = BACKEND / "weights" / CHECKPOINT_FILE
    if not checkpoint.is_file():
        sys.exit(f"No existe {checkpoint}.")
    supabase_url = leer_env("SUPABASE_URL")
    jwks_url = leer_env("SUPABASE_JWKS_URL")
    clave = leer_env("SUPABASE_SERVICE_ROLE_KEY")
    # Llave pública (anon/publishable): las RPC de la Fase 8 viajan con el JWT del usuario.
    anon = leer_env("SUPABASE_ANON_KEY")
    if not args.solo_modelo and not (supabase_url and jwks_url and clave and anon):
        sys.exit(
            "Faltan SUPABASE_URL, SUPABASE_JWKS_URL, SUPABASE_SERVICE_ROLE_KEY o "
            "SUPABASE_ANON_KEY en backend/.env."
        )

    api = HfApi()
    usuario = api.whoami()["name"]
    repo_modelo = f"{usuario}/{args.modelo}"
    space = f"{usuario}/{args.space}"
    url = f"https://{usuario.lower()}-{args.space.lower()}.hf.space".replace("_", "-")

    print(f"== Modelo privado {repo_modelo}")
    api.create_repo(repo_modelo, repo_type="model", private=True, exist_ok=True)
    if api.model_info(repo_modelo).private is not True:
        sys.exit(f"{repo_modelo} existe y NO es privado: no se sube el checkpoint.")
    local_sha = sha256(checkpoint)
    if sha_remoto(api, repo_modelo, CHECKPOINT_FILE) == local_sha:
        print("   checkpoint sin cambios")
    else:
        api.upload_file(
            path_or_fileobj=str(checkpoint),
            path_in_repo=CHECKPOINT_FILE,
            repo_id=repo_modelo,
            repo_type="model",
            commit_message=f"Checkpoint {CHECKPOINT_FILE} ({local_sha[:12]})",
        )
    revision = api.model_info(repo_modelo).sha
    if not revision:
        sys.exit("No se pudo leer la revisión del repositorio de modelo.")

    if args.solo_modelo:
        print(f"Configura en el servicio: HF_MODEL_REPO={repo_modelo} HF_MODEL_REVISION={revision}")
        return

    print(f"== Space público {space}")
    api.create_repo(space, repo_type="space", space_sdk="docker", private=False, exist_ok=True)
    variables = {
        "SUPABASE_URL": supabase_url,
        "SUPABASE_JWKS_URL": jwks_url,
        "SUPABASE_JWT_AUDIENCE": "authenticated",
        "SUPABASE_ANON_KEY": anon,
        "STORAGE_BUCKET": "evidencias-campo",
        "HF_MODEL_REPO": repo_modelo,
        "HF_MODEL_REVISION": revision,
        "HF_CACHE_DIR": CACHE_HF,
    }
    for clave_var, valor in variables.items():
        api.add_space_variable(space, clave_var, valor)
    api.add_space_secret(space, "SUPABASE_SERVICE_ROLE_KEY", clave)
    clave = ""
    lectura = os.environ.get("ROYA_HF_TOKEN_LECTURA", "")
    if lectura:
        api.add_space_secret(space, "HF_TOKEN", lectura)
        lectura = ""
        print("   secreto HF_TOKEN configurado desde ROYA_HF_TOKEN_LECTURA")
    else:
        print(
            "   AVISO: falta el secreto HF_TOKEN (token de SOLO LECTURA del modelo privado).\n"
            f"   Agrégalo en https://huggingface.co/spaces/{space}/settings"
            " → Variables and secrets."
        )

    with tempfile.TemporaryDirectory() as tmp:
        carpeta = Path(tmp)
        preparar_space(carpeta)
        api.upload_folder(
            folder_path=str(carpeta),
            repo_id=space,
            repo_type="space",
            commit_message="Despliegue de la API de inferencia",
            delete_patterns=["app/**", "weights/**"],
        )

    print(f"== Esperando el build del Space ({url})")
    esperar(api, space, url, args.esperar)
    print(f"Build de release: EXPO_PUBLIC_INFERENCE_API_URL={url} en mobile/.env.production")


if __name__ == "__main__":
    main()
