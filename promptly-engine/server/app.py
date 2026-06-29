"""FastAPI application for the engine service."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError

from server.config import validate_env
from server.routes import router as engine_router
from utils.logger import get_logger


logger = get_logger("engine_service")

app = FastAPI()


@app.on_event("startup")
def startup() -> None:
    """Validate environment on startup."""
    validate_env()
    logger.info("Engine service startup complete")


@app.exception_handler(RequestValidationError)
def validation_error_handler(request: Request, exc: RequestValidationError):
    logger.error(
        "Validation error",
        extra={"context": {"path": request.url.path}},
    )
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "ENGINE_ERROR",
                "message": "Invalid request",
            }
        },
    )


@app.exception_handler(Exception)
def unhandled_error_handler(request: Request, exc: Exception):
    logger.error(
        "Unhandled error",
        extra={"context": {"path": request.url.path}},
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "ENGINE_ERROR",
                "message": "Engine error",
            }
        },
    )


@app.get("/health")
def health():
    """Health check endpoint."""
    return {"status": "ok"}


app.include_router(engine_router)
