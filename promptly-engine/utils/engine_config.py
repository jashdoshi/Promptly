from dataclasses import dataclass

from utils.config import DEFAULT_MODEL


@dataclass(frozen=True)
class EngineConfig:
    questionnaire_model: str | None = None
    optimizer_model: str | None = None


def resolve_engine_config(engine_config: EngineConfig | None) -> EngineConfig:
    if engine_config is None:
        return EngineConfig(
            questionnaire_model=DEFAULT_MODEL,
            optimizer_model=DEFAULT_MODEL,
        )

    questionnaire_model = (
        engine_config.questionnaire_model or DEFAULT_MODEL
    )
    optimizer_model = engine_config.optimizer_model or DEFAULT_MODEL

    if (
        questionnaire_model == engine_config.questionnaire_model
        and optimizer_model == engine_config.optimizer_model
    ):
        return engine_config

    return EngineConfig(
        questionnaire_model=questionnaire_model,
        optimizer_model=optimizer_model,
    )
