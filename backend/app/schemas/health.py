from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    version: str
    model_loaded: bool
    modelo_arquitectura: str
    checkpoint_version: str | None
    clases: list[str]
