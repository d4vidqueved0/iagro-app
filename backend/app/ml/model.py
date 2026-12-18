"""Carga del checkpoint EfficientNetB0 (CPU) e inferencia."""

import hashlib
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

import torch
from PIL import Image
from torch import nn
from torchvision.models import efficientnet_b0

from app.ml.classes import CLASES, CLASES_ENTRENAMIENTO, NUM_CLASES
from app.ml.transforms import preprocesar


class CheckpointInvalidoError(RuntimeError):
    """El checkpoint no existe, no coincide con su hash o no es compatible con el modelo."""


@dataclass(frozen=True)
class ModeloCargado:
    modelo: nn.Module
    checkpoint_version: str
    sha256: str


def sha256_archivo(ruta: Path) -> str:
    h = hashlib.sha256()
    with ruta.open("rb") as f:
        for bloque in iter(lambda: f.read(1024 * 1024), b""):
            h.update(bloque)
    return h.hexdigest()


def construir_arquitectura() -> nn.Module:
    """EfficientNetB0 sin pesos preentrenados y con capa final de 5 salidas."""
    return efficientnet_b0(weights=None, num_classes=NUM_CLASES)


def _extraer(obj: object) -> tuple[dict[str, torch.Tensor], Mapping[str, int] | None]:
    """Admite un state_dict plano o un dict con `modelo`/`model_state_dict`/`state_dict` y,
    opcionalmente, `class_to_idx` (dict) o `clases` (lista en orden de índice)."""
    if not isinstance(obj, Mapping):
        raise CheckpointInvalidoError("El checkpoint no es un diccionario de pesos")
    clases: Mapping[str, int] | None = None
    estado: object = obj
    for clave in ("modelo", "model_state_dict", "state_dict"):
        if clave in obj:
            estado = obj[clave]
            meta = obj.get("class_to_idx")
            lista = obj.get("clases")
            if meta is not None:
                if not isinstance(meta, Mapping):
                    raise CheckpointInvalidoError("class_to_idx debe ser un diccionario")
                clases = meta
            elif lista is not None:
                es_lista = isinstance(lista, (list, tuple))
                if not es_lista or not all(isinstance(c, str) for c in lista):
                    raise CheckpointInvalidoError("clases debe ser una lista de nombres")
                clases = {c: i for i, c in enumerate(lista)}
            break
    if not isinstance(estado, Mapping):
        raise CheckpointInvalidoError("state_dict inválido")
    pesos: dict[str, torch.Tensor] = {}
    for k, v in estado.items():
        if not isinstance(k, str) or not isinstance(v, torch.Tensor):
            raise CheckpointInvalidoError("state_dict con entradas no tensoriales")
        pesos[k.removeprefix("module.")] = v  # checkpoints entrenados con DataParallel
    return pesos, clases


def _verificar_clases(class_to_idx: Mapping[str, int]) -> None:
    orden = sorted(class_to_idx.items(), key=lambda kv: kv[1])
    nombres = tuple(c for c, _ in orden)
    if [i for _, i in orden] != list(range(NUM_CLASES)) or nombres not in (
        CLASES_ENTRENAMIENTO,
        CLASES,
    ):
        raise CheckpointInvalidoError(
            f"Orden de clases del checkpoint {dict(class_to_idx)} no coincide con "
            f"{CLASES_ENTRENAMIENTO}"
        )


def cargar_modelo(ruta: Path, checkpoint_version: str, sha256_esperado: str) -> ModeloCargado:
    if not checkpoint_version:
        raise CheckpointInvalidoError("CHECKPOINT_VERSION es obligatorio para cargar el modelo")
    if not ruta.is_file():
        raise CheckpointInvalidoError(f"No existe el checkpoint {ruta}")
    sha = sha256_archivo(ruta)
    if sha256_esperado and sha != sha256_esperado.lower():
        raise CheckpointInvalidoError(f"SHA-256 del checkpoint no coincide ({sha})")

    try:
        obj = torch.load(ruta, map_location="cpu", weights_only=True)
    except Exception as exc:  # cualquier fallo de deserialización invalida el checkpoint
        raise CheckpointInvalidoError(f"No se pudo leer el checkpoint: {exc}") from exc
    pesos, class_to_idx = _extraer(obj)
    if class_to_idx is not None:
        _verificar_clases(class_to_idx)

    modelo = construir_arquitectura()
    try:
        modelo.load_state_dict(pesos, strict=True)
    except RuntimeError as exc:
        raise CheckpointInvalidoError(f"Pesos incompatibles con EfficientNetB0/5: {exc}") from exc
    modelo.eval()
    return ModeloCargado(modelo=modelo, checkpoint_version=checkpoint_version, sha256=sha)


def predecir(modelo: nn.Module, imagen: Image.Image) -> list[float]:
    """Probabilidades softmax en el orden de CLASES. CPU-bound: ejecutar fuera del event loop."""
    entrada = preprocesar(imagen)
    with torch.no_grad():
        logits = modelo(entrada)
    if logits.shape != (1, NUM_CLASES):
        raise RuntimeError(f"Salida inesperada del modelo: {tuple(logits.shape)}")
    probs = torch.softmax(logits[0].to(torch.float64), dim=0)
    return [float(p) for p in probs]
