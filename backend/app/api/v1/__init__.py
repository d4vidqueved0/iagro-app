"""Router versionado /v1."""

from fastapi import APIRouter

from app.api.v1.alerta_roya import router as alerta_roya_router
from app.api.v1.predict import router as predict_router
from app.api.v1.revision import router as revision_router

router = APIRouter(prefix="/v1")
router.include_router(predict_router)
router.include_router(revision_router)
router.include_router(alerta_roya_router)
