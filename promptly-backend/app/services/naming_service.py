"""OpenAI-based session naming.

This service generates a short title for a session. It must never log prompt
text or user content.
"""

from __future__ import annotations

import httpx

from app.config import AppConfig
from app.logging.logger import get_logger


logger = get_logger("naming_service")


class NamingService:
    """Generates short session names using OpenAI."""

    def __init__(self, config: AppConfig):
        self._api_key = config.openai_api_key

    def generate_session_name(self, prompt: str) -> str | None:
        """Return a short title for the session or None on failure."""

        # Keep this fast so session creation doesn't feel blocked.
        timeout = httpx.Timeout(5.0)

        payload = {
            "model": "gpt-4o-mini",
            "temperature": 0,
            "max_tokens": 24,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You name user prompt-optimization sessions. "
                        "Return a short title (3-6 words). "
                        "Plain text only. No quotes. No punctuation. Use Title case."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        "Create a short session title for this prompt:\n\n" + prompt
                    ),
                },
            ],
        }

        logger.info("Session naming start")

        try:
            response = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=timeout,
            )
        except Exception:
            logger.error("Session naming request failed")
            return None

        if response.status_code >= 400:
            logger.error(
                "Session naming error response",
                extra={"context": {"status_code": response.status_code}},
            )
            return None

        try:
            data = response.json()
            text = (
                data.get("choices", [{}])[0]
                .get("message", {})
                .get("content", "")
                .strip()
            )
        except Exception:
            logger.error("Session naming parse failed")
            return None

        if not text:
            logger.warn("Session naming empty")
            return None

        # Safety: keep it short.
        if len(text) > 80:
            text = text[:80].strip()

        logger.info("Session naming success")
        return text

