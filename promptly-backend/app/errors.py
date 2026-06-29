"""Error types for consistent API responses."""

from dataclasses import dataclass
from fastapi import status


@dataclass
class ApiError(Exception):
    """Typed API error with code, message, and HTTP status."""
    code: str
    message: str
    status_code: int = status.HTTP_400_BAD_REQUEST
