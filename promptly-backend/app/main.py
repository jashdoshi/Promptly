"""FastAPI application entrypoint."""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError

from app.api.me import router as me_router
from app.api.sessions import router as sessions_router
from app.api.engine import router as engine_router
from app.api.usage import router as usage_router
from app.api.plan import router as plan_router
from app.config import load_config
from app.errors import ApiError
from app.logging.logger import get_logger

logger = get_logger("main")

app = FastAPI(
    swagger_ui_init_oauth={},
    openapi_tags=[
        {"name": "auth", "description": "Authentication-protected endpoints"}
    ],
)


ALLOWED_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://www.trypromptlyapp.com",
]

# In development, allow LAN origins so you can test on phones/tablets.
# This keeps production strict while avoiding "ERR_NETWORK" caused by CORS blocks.
DEV_CORS_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$"


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_CORS_ORIGINS,
    allow_origin_regex=DEV_CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def custom_openapi():
    """Inject Bearer auth scheme into OpenAPI schema."""
    if app.openapi_schema:
        return app.openapi_schema
    openapi_schema = get_openapi(
        title=app.title,
        version=app.version,
        description=app.description,
        routes=app.routes,
    )
    openapi_schema.setdefault("components", {})
    openapi_schema["components"].setdefault("securitySchemes", {})
    openapi_schema["components"]["securitySchemes"]["BearerAuth"] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
    }
    openapi_schema["security"] = [{"BearerAuth": []}]
    app.openapi_schema = openapi_schema
    return app.openapi_schema


app.openapi = custom_openapi


@app.on_event("startup")
def startup() -> None:
    """Initialize application state at startup."""
    config = load_config()
    app.state.config = config
    logger.info(
        "CORS configured",
        extra={
            "context": {
                "origins": ALLOWED_CORS_ORIGINS,
                "origin_regex": DEV_CORS_ORIGIN_REGEX,
            }
        },
    )
    logger.info("Backend startup complete")


@app.middleware("http")
async def request_logger(request: Request, call_next):
    """Log request lifecycle for traceability."""
    logger.debug(
        "Request start",
        extra={
            "context": {
                "method": request.method,
                "path": request.url.path,
            }
        },
    )
    response = await call_next(request)
    logger.debug(
        "Request end",
        extra={
            "context": {
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
            }
        },
    )
    return response


@app.exception_handler(ApiError)
def api_error_handler(request: Request, exc: ApiError):
    """Return consistent error responses for known API errors."""
    logger.error(
        "API error",
        extra={
            "context": {
                "code": exc.code,
                "message": exc.message,
                "path": request.url.path,
            }
        },
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.exception_handler(RequestValidationError)
def validation_error_handler(request: Request, exc: RequestValidationError):
    """Return consistent error responses for validation errors."""
    logger.error(
        "Validation error",
        extra={
            "context": {
                "path": request.url.path,
                "errors": exc.errors(),
            }
        },
    )
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid request",
            }
        },
    )


@app.exception_handler(Exception)
def unhandled_error_handler(request: Request, exc: Exception):
    """Return consistent error response for unexpected errors."""
    logger.error(
        "Unhandled error",
        extra={"context": {"path": request.url.path}},
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {"code": "INTERNAL_ERROR", "message": "Server error"}
        },
    )


@app.get("/health")
def health():
    """Health check endpoint."""
    return {"status": "ok"}


app.include_router(me_router)
app.include_router(sessions_router)
app.include_router(engine_router)
app.include_router(usage_router)
app.include_router(plan_router)
