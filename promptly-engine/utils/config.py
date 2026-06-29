"""
Engine-level configuration.
All tunables live here.
"""
DEFAULT_MODEL: str = "gpt-4o-mini"
DEFAULT_TEMPERATURE: float = 0.5
DEFAULT_MAX_QUESTIONS: int = 7


def is_gpt5_model(model_name: str) -> bool:
    """Return True when the configured model is in the GPT-5 family."""
    return model_name.startswith("gpt-5")


def build_reasoning_options(model_name: str) -> dict[str, dict[str, str]]:
    """
    Return model kwargs for reasoning effort.

    We only set reasoning effort for GPT-5 family models. Non-GPT-5 models
    keep current behavior and receive no additional options.
    """
    if not is_gpt5_model(model_name):
        return {}
    return {"reasoning": {"effort": "minimal"}}
