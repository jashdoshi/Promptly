from typing import List, Optional
from pydantic import BaseModel, Field


class QuestionAnswer(BaseModel):
    """
    Raw answer to a single clarification question.

    Mechanical representation:
    - No interpretation
    - No summarization
    - Fully reversible
    """

    question_id: str = Field(
        description="ID of the question being answered"
    )

    selected_options: Optional[List[str]] = Field(
        default=None,
        description="Selected MCQ options, if applicable"
    )

    other_text: Optional[str] = Field(
        default=None,
        description="Free-form 'Other' input or text answer"
    )
