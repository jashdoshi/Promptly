"""
Lightweight structured engine logger.

Supports:
- human-readable logs
- optional structured context via `extra={"context": {...}}`
- future compatibility with JSON log processors
"""

import logging
import json


class ContextFormatter(logging.Formatter):
    """
    Custom formatter that appends structured context if present.
    """

    def format(self, record: logging.LogRecord) -> str:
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
    logger = logging.getLogger(name)

    if logger.handlers:
        return logger

    logger.setLevel(logging.INFO)

    handler = logging.StreamHandler()
    formatter = ContextFormatter(
        "[%(levelname)s] %(name)s :: %(message)s"
    )
    handler.setFormatter(formatter)

    logger.addHandler(handler)
    logger.propagate = False

    return logger
