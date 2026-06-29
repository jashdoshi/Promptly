"""HTTP client for Promptly engine API."""

import httpx
from typing import Iterable

from app.config import AppConfig
from app.errors import ApiError
from app.logging.logger import get_logger


logger = get_logger("engine_service")


class EngineService:
    """Thin wrapper around engine HTTP endpoints."""

    def __init__(self, config: AppConfig):
        """Configure engine base URL and timeout."""
        self.config = config
        self.timeout = config.engine_request_timeout_seconds

    def _post(self, path: str, payload: dict) -> dict:
        """Send a POST request to the engine and return JSON."""
        url = f"{self.config.engine_base_url.rstrip('/')}{path}"
        logger.info(
            "Engine request",
            extra={"context": {"url": url}},
        )
        try:
            response = httpx.post(
                url, json=payload, timeout=self.timeout
            )
        except Exception as exc:
            logger.error("Engine request failed")
            raise ApiError(
                "ENGINE_ERROR",
                "Engine request failed",
                status_code=502,
            ) from exc

        if response.status_code >= 400:
            logger.error(
                "Engine error response",
                extra={
                    "context": {
                        "status_code": response.status_code
                    }
                },
            )
            raise ApiError(
                "ENGINE_ERROR",
                "Engine error",
                status_code=502,
            )

        return response.json()

    def analyze_intent(self, prompt: str, model: str) -> dict:
        """Call engine intent analysis endpoint."""
        payload = {"prompt": prompt, "model": model}
        return self._post("/intent/analyze", payload)

    def generate_questionnaire(
        self, prompt: str, intent: str, model: str
    ) -> dict:
        """Call engine questionnaire generation endpoint."""
        payload = {
            "prompt": prompt,
            "intent": intent,
            "model": model,
        }
        return self._post("/questionnaire/generate", payload)

    def optimize(
        self,
        original_prompt: str,
        intent: str,
        context: dict,
        model: str,
    ) -> dict:
        """Call engine optimization endpoint."""
        payload = {
            "original_prompt": original_prompt,
            "intent": intent,
            "context": context,
            "model": model,
        }
        return self._post("/optimize", payload)

    def optimize_stream(
        self,
        original_prompt: str,
        intent: str,
        context: dict,
        model: str,
    ) -> Iterable[str]:
        """
        Call engine optimization streaming endpoint.

        Returns an iterator of plain-text chunks (deltas) that make up the optimized prompt.
        """
        payload = {
            "original_prompt": original_prompt,
            "intent": intent,
            "context": context,
            "model": model,
        }

        url = f"{self.config.engine_base_url.rstrip('/')}/optimize/stream"
        logger.info("Engine stream request", extra={"context": {"url": url}})

        try:
            with httpx.stream(
                "POST",
                url,
                json=payload,
                timeout=self.timeout,
            ) as response:
                if response.status_code >= 400:
                    logger.error(
                        "Engine stream error response",
                        extra={
                            "context": {
                                "status_code": response.status_code
                            }
                        },
                    )
                    raise ApiError(
                        "ENGINE_ERROR",
                        "Engine error",
                        status_code=502,
                    )

                for chunk in response.iter_text(chunk_size=128):
                    if chunk:
                        yield chunk
        except ApiError:
            raise
        except Exception as exc:
            logger.error("Engine stream request failed")
            raise ApiError(
                "ENGINE_ERROR",
                "Engine request failed",
                status_code=502,
            ) from exc
