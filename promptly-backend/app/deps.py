"""FastAPI dependency providers for shared resources."""

from fastapi import Request, Depends

from app.config import AppConfig
from app.db.supabase_client import get_service_client
from app.repositories.sessions_repo import SessionsRepository
from app.repositories.plan_repo import PlanRepository
from app.repositories.usage_repo import UsageRepository
from app.repositories.users_repo import UsersRepository
from app.services.plan_service import PlanService
from app.services.usage_service import UsageService
from app.services.engine_service import EngineService
from app.services.session_service import SessionService
from app.services.naming_service import NamingService


def get_config(request: Request) -> AppConfig:
    """Return the validated app config from application state."""
    return request.app.state.config


def get_supabase_service_client(request: Request):
    """Return a Supabase service-role client."""
    config = request.app.state.config
    return get_service_client(config)


def get_sessions_repo(client=Depends(get_supabase_service_client)):
    """Provide a sessions repository."""
    return SessionsRepository(client)


def get_plan_repo(client=Depends(get_supabase_service_client)):
    """Provide a plan repository."""
    return PlanRepository(client)


def get_usage_repo(client=Depends(get_supabase_service_client)):
    """Provide a usage repository."""
    return UsageRepository(client)


def get_users_repo(client=Depends(get_supabase_service_client)):
    """Provide a users repository."""
    return UsersRepository(client)


def get_plan_service(repo=Depends(get_plan_repo)):
    """Provide the plan service."""
    return PlanService(repo)


def get_usage_service(repo=Depends(get_usage_repo)):
    """Provide the usage service."""
    return UsageService(repo)


def get_engine_service(config=Depends(get_config)):
    """Provide the engine service."""
    return EngineService(config)


def get_naming_service(config=Depends(get_config)):
    """Provide the naming service."""
    return NamingService(config)


def get_session_service(
    sessions_repo=Depends(get_sessions_repo),
    plan_service=Depends(get_plan_service),
    usage_service=Depends(get_usage_service),
    engine_service=Depends(get_engine_service),
    naming_service=Depends(get_naming_service),
):
    """Provide the session service."""
    return SessionService(
        sessions_repo=sessions_repo,
        plan_service=plan_service,
        usage_service=usage_service,
        engine_service=engine_service,
        naming_service=naming_service,
    )
