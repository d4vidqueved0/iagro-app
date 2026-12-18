# API FastAPI + inferencia EfficientNetB0 en CPU (linux/amd64): Render (build desde GitHub) o
# Google Cloud Run.
#   docker build --platform linux/amd64 -t roya-trigo-api ./backend
#   (o en la nube, sin Docker local: ver backend/deploy/cloudrun.ps1)
# El checkpoint (*.pth) está ignorado por Git. Si está en backend/weights/ al construir, va dentro
# de la imagen (Cloud Run); si no (Render), se descarga al arrancar del repositorio privado de
# Hugging Face (HF_MODEL_REPO, HF_MODEL_REVISION y el secreto HF_TOKEN). En ambos casos se fijan
# aquí su nombre, versión y SHA-256: al arrancar se verifica el hash y MODEL_REQUIRED=true impide
# servir sin el modelo correcto.
# Al cambiar de checkpoint: actualizar CHECKPOINT_FILE, CHECKPOINT_VERSION y CHECKPOINT_SHA256
# (y backend/weights/README.md).

# ---------- Etapa 1: dependencias en un venv aislado ----------
FROM --platform=linux/amd64 python:3.12-slim AS deps

ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt requirements-ml.txt ./
# requirements-ml.txt fija el índice CPU de PyTorch: sin binarios CUDA en la imagen.
RUN pip install -r requirements.txt -r requirements-ml.txt \
    && find /opt/venv -type d -name "__pycache__" -prune -exec rm -rf {} + \
    && rm -rf /opt/venv/lib/python3.12/site-packages/torch/include \
              /opt/venv/lib/python3.12/site-packages/torch/share

# ---------- Etapa 2: imagen de ejecución ----------
FROM --platform=linux/amd64 python:3.12-slim AS runtime

ARG CHECKPOINT_FILE=efficientnetb0_mejor.pth
ARG CHECKPOINT_VERSION=effb0-2026-11-11-e11
ARG CHECKPOINT_SHA256=73974143446ac5c7d3a898a72b19761aea0bf720433729f81f479413eb33c199

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    # 1 vCPU en Cloud Run: un solo hilo evita sobresuscripción de OpenMP/MKL.
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    TORCH_THREADS=1 \
    MODEL_REQUIRED=true \
    MODEL_CHECKPOINT_PATH=/app/weights/${CHECKPOINT_FILE} \
    CHECKPOINT_VERSION=${CHECKPOINT_VERSION} \
    CHECKPOINT_SHA256=${CHECKPOINT_SHA256} \
    # Si el .pth no está en la imagen (build desde GitHub, p. ej. Render), se descarga del repo
    # privado de Hugging Face. El usuario `app` no puede escribir en /app: la caché y los logs de
    # huggingface_hub (incluido Xet) van a /tmp.
    HF_HOME=/tmp/hf \
    HF_CACHE_DIR=/tmp/hf \
    PORT=8080

RUN groupadd --system app && useradd --system --gid app --home-dir /app app
WORKDIR /app

COPY --from=deps /opt/venv /opt/venv
COPY --chown=app:app app/ ./app/
COPY --chown=app:app weights/ ./weights/

USER app
EXPOSE 8080

# Un worker: Cloud Run usa concurrencia 1 y escala por instancias (0 → 2).
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers 1 --no-access-log --timeout-graceful-shutdown 10"]
