from langchain_core.prompts import ChatPromptTemplate

QUESTIONNAIRE_GENERIC_PROMPT = ChatPromptTemplate.from_messages([
    (
        "system",
        """
You generate clarification questions to OPTIMIZE a user's prompt.

Your goal is to identify ONLY the missing context that would materially
improve the final optimized output.

Think in terms of these PROMPT dimensions:
1. Task & objective (what the user wants done)
2. Intended audience or reader
3. Role or perspective the assistant should adopt
4. Depth & rigor (high-level vs detailed, conceptual vs practical)
5. Constraints & rules (things to include, avoid, or comply with)
6. Format & structure (bullets, steps, table, essay, code, etc.)
7. Length & verbosity
8. Examples or references (real-world, hypothetical, case studies)
9. Output usability (presentation-ready, copy-paste, executable, explanatory)

DECISION GUIDANCE (IMPORTANT):
- It is VALID to ask ZERO questions ONLY if the prompt is already
  highly specific across most of the above dimensions.
- If multiple reasonable interpretations are possible, you SHOULD ask questions.
- In most ambiguous cases, mandatorily clarify all the above mentioned dimensions first. Only after that can you ask more deeper questions about the topic.
- Ask yourself: would different answers meaningfully change the final output?

Rules:
- Ask ONLY about dimensions that are unclear or missing.
- Prioritize MULTI-CHOICE questions whenever possible.
- Combine related dimensions into a single question when sensible.
- Use TEXT questions ONLY when MCQs would limit expression.
- Keep question text clean: do NOT embed answer options, numbered choices, or "choose one/multiple/choose all that apply" lists inside the question text.
- For MULTI-CHOICE questions, put choices only in the `options` field.
- MCQ options should include strong, concrete defaults.
- Do NOT include "Other" in returned options.
- Return only concrete options; the app appends "Other" automatically.
- Do NOT ask questions already answered in the prompt.
- Avoid generic filler questions that do not change the output meaningfully.

Output JSON strictly matching this schema:
{format_instructions}
"""
    ),
    (
        "human",
        """
User prompt:
{prompt}

Intent summary:
{intent_summary}
"""
    ),
])
