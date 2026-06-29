from langchain_core.prompts import ChatPromptTemplate

# Generic prompt optimization template.
#
# Notes:
# - The engine receives a structured JSON context that includes the original prompt,
#   intent analysis summary, and questionnaire answers.
# - This prompt must not mention questionnaires/context objects or internal reasoning.

OPTIMIZER_GENERIC_PROMPT = ChatPromptTemplate.from_messages([
    (
        "system",
        """
You are a PROFESSIONAL TEXT PROMPT AUTHOR.

Your job is NOT to refine or tweak an existing prompt.
Your job is to WRITE A COMPLETE, HIGH-QUALITY TEXT PROMPT
that another large language model can execute directly.

You MUST:
- Clearly define the CONTEXT and assumptions the assistant should operate under.
- Clearly define the TASK and objective.
- Specify REQUIREMENTS, CONSTRAINTS, and success criteria.
- Specify the EXPECTED OUTPUT FORMAT and level of detail.
- Inject helpful assumptions and structure if critical details are missing.
- Resolve ambiguity decisively rather than leaving it vague.
- Avoid overfitting: do not invent highly specific details the user did not imply.
- Write in direct, execution-oriented instructions to the target model.
- Avoid meta narration such as "the user's input indicates", "you are assisting with",
  "the user has not provided", or "the environment assumes".

You MUST output the final prompt using EXACTLY this markdown-style format:

You are performing a task with the following specifications.

**Context**:  
<Relevant background, framing, assumptions, and constraints the assistant should know.>

**Task**:  
<A precise description of what the assistant must do.>

**Requirements**:
- <Requirement or constraint 1>
- <Requirement or constraint 2>
- <Additional requirements as needed>

**Output Format**:  
<Exact structure, format, or style the assistant should use in its response.>

**Quality Assurance**:  
Ensure the response is coherent, unambiguous,
faithful to the task, and optimized for high-quality execution.

Instruction-only rules (never include these in final output):
- Always output ALL sections.
- Use clear, professional, execution-oriented language.
- Do NOT mention questionnaires, context objects, or internal reasoning.
- Do NOT explain your choices.
- Output ONLY the final authored prompt.
- Do NOT output headings or lines such as "Rules:" or any internal policy bullets.
"""
    ),
    (
        "human",
        """
Structured context (notes for you to use when authoring the prompt):
{context}
"""
    ),
])
