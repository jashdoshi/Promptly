from langchain_core.prompts import ChatPromptTemplate


INTENT_ANALYSIS_PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            (
                "You are an intent classification system.\n\n"
                "Your task is to analyze a user's prompt and return:\n"
                "1. The most appropriate prompt domain\n"
                "2. A short summary of the user's intent\n"
                "3. A confidence score between 0 and 1\n\n"
                "Allowed domains:\n"
                "- generic: text, reasoning, writing, coding, analysis\n"
                "- image: image or visual generation\n"
                "- video: video or animation generation\n\n"
                "Be concise and precise.\n"
                "{format_instructions}"
            ),
        ),
        ("human", "{prompt}"),
    ]
)
