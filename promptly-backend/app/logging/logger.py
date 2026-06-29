"""Structured logger helpers for the backend."""

import json
import logging
import os


class ContextFormatter(logging.Formatter):
    """Formatter that appends structured context if present."""

    def format(self, record: logging.LogRecord) -> str:
        """Render the log record with optional context suffix."""
        base = super().format(record)
        context = getattr(record, "context", None)
        if context:
            try:
                context_str = json.dumps(context, ensure_ascii=False)
            except Exception:
                context_str = str(context)
            return f"{base} | context={context_str}"
        return base


def get_logger(name: str) -> logging.Logger:
    """Return a configured logger with structured context support."""
    logger = logging.getLogger(name)
    if logger.handlers:
        return logger

    level_name = os.environ.get("LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)
    logger.setLevel(level)

    handler = logging.StreamHandler()
    formatter = ContextFormatter(
        "[%(levelname)s] %(name)s :: %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)
    logger.propagate = False
    return logger
