"""Supabase client factory."""

import httpx
from supabase import create_client, Client
from supabase.lib.client_options import SyncClientOptions

from app.config import AppConfig
from app.logging.logger import get_logger


logger = get_logger("supabase_client")


_SERVICE_CLIENT: Client | None = None
_SERVICE_CLIENT_KEY: tuple[str, str] | None = None


def get_service_client(config: AppConfig) -> Client:
    """Return a cached service-role Supabase client.

    Creating a new client for every request forces repeated TLS handshakes and
    increases the likelihood of connect timeouts on slower networks.
    """
    global _SERVICE_CLIENT, _SERVICE_CLIENT_KEY

    key = (config.supabase_url, config.supabase_service_role_key)
    if _SERVICE_CLIENT is not None and _SERVICE_CLIENT_KEY == key:
        return _SERVICE_CLIENT

    logger.info("Initializing Supabase service client")

    # Supabase PostgREST calls can be chatty; keep a shared HTTP pool with a
    # higher connect timeout to avoid intermittent TLS handshake timeouts.
    timeout = httpx.Timeout(120.0, connect=30.0)
    httpx_client = httpx.Client(
        timeout=timeout,
        limits=httpx.Limits(
            max_keepalive_connections=20,
            max_connections=50,
        ),
    )

    options = SyncClientOptions(
        postgrest_client_timeout=timeout,
        httpx_client=httpx_client,
    )

    _SERVICE_CLIENT = create_client(
        config.supabase_url, config.supabase_service_role_key, options
    )
    _SERVICE_CLIENT_KEY = key
    return _SERVICE_CLIENT
