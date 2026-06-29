from pydantic import BaseModel, Field


class ProcessingTimeMetrics(BaseModel):
    """
    Captures engine processing time across pipeline stages.

    All values are in milliseconds.

    - day1_intent_ms: Time spent on intent analysis (Day 1)
    - day2_questionnaire_ms: Time spent generating clarification questions (Day 2)
    - day3_context_ms: Time spent building structured context (Day 3)
    - day4_optimization_ms: Pure optimization compute time
      (context -> optimized prompt) (Day 4)
    - end_to_end_ms: Total engine processing time
      (sum of Day 1–4 timings)
    """

    day1_intent_ms: int = Field(
        description="Time spent on intent analysis (Day 1) in milliseconds"
    )

    day2_questionnaire_ms: int = Field(
        description="Time spent on questionnaire generation (Day 2) in milliseconds"
    )

    day3_context_ms: int = Field(
        description="Time spent on context construction (Day 3) in milliseconds"
    )

    day4_optimization_ms: int = Field(
        description="Pure optimization compute time (Day 4) in milliseconds"
    )

    end_to_end_ms: int = Field(
        description="Total engine processing time (sum of Day 1–4) in milliseconds"
    )



class StructuralCompletenessMetrics(BaseModel):
    """
    Captures semantic structural completeness of the optimized prompt.
    """

    present_sections: int = Field(
        description="Number of required sections present in the prompt"
    )

    expected_sections: int = Field(
        description="Total number of required sections for the domain"
    )


class ClarificationMetrics(BaseModel):
    """
    Captures questionnaire usage.
    """

    questions_generated: int = Field(
        description="Number of clarification questions generated"
    )

    answers_used: int = Field(
        description="Number of clarification answers used in optimization"
    )


class EngineMetrics(BaseModel):
    """
    Aggregate metrics emitted by the engine.
    """

    processing_time: ProcessingTimeMetrics
    structural_completeness: StructuralCompletenessMetrics
    clarifications: ClarificationMetrics
    transformation_type: str
