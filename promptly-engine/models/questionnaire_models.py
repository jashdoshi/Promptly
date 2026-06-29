from typing import List
from pydantic import BaseModel, Field
from models.question_models import Question


class QuestionnaireResponse(BaseModel):
    """
    Wrapper for dynamically generated questionnaire.
    """
    questions: List[Question] = Field(
        default_factory=list,
        description="Dynamically generated clarification questions"
    )
