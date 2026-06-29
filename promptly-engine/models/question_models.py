from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field, model_validator


class QuestionType(str, Enum):
    """
    Supported question input types.
    """
    multi_choice = "multi_choice"
    text = "text"


class Question(BaseModel):
    """
    User-facing clarification question.
    For multi_choice questions, an implicit 'Other' text input ALWAYS exists.
    """

    id: str = Field(description="Stable question identifier")
    text: str = Field(description="Question text shown to the user")
    type: QuestionType = Field(description="Input type")
    options: Optional[List[str]] = Field(
        default=None,
        description="Suggested options for multi-choice questions"
    )
    required: bool = Field(
        default=True,
        description="Whether the question must be answered"
    )

    @model_validator(mode="after")
    def normalize_options(self) -> "Question":
        """
        Normalize options so every multi_choice question has a deterministic
        trailing "Other" option.
        """
        if self.type != QuestionType.multi_choice:
            self.options = None
            return self

        raw_options = self.options or []
        cleaned: list[str] = []
        for option in raw_options:
            if not isinstance(option, str):
                continue
            normalized = option.strip()
            if not normalized:
                continue
            if normalized.lower() == "other":
                continue
            cleaned.append(normalized)

        cleaned.append("Other")
        self.options = cleaned
        return self
