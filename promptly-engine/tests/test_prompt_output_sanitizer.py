from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from utils.prompt_output_sanitizer import (
    GenericStreamSanitizer,
    sanitize_generic_prompt_output,
)


def test_sanitize_generic_truncates_rules_block():
    raw = (
        "You are performing a task with the following specifications.\n\n"
        "**Context**:\nA\n\n"
        "**Task**:\nB\n\n"
        "**Requirements**:\n- One\n\n"
        "**Output Format**:\nC\n\n"
        "**Quality Assurance**:\nD\n\n"
        "Rules:\n"
        "- Always output ALL sections.\n"
        "- Do NOT mention questionnaires, context objects, or internal reasoning.\n"
    )

    cleaned, changed = sanitize_generic_prompt_output(raw)

    assert changed is True
    assert "Rules:" not in cleaned
    assert "questionnaires, context objects, or internal reasoning" not in cleaned
    assert "**Quality Assurance**" in cleaned


def test_sanitize_generic_removes_policy_lines_without_rules_marker():
    raw = (
        "You are performing a task with the following specifications.\n\n"
        "**Context**:\nA\n\n"
        "- Do NOT explain your choices.\n"
        "**Task**:\nB\n"
    )

    cleaned, changed = sanitize_generic_prompt_output(raw)

    assert changed is True
    assert "Do NOT explain your choices" not in cleaned
    assert "**Task**" in cleaned


def test_sanitize_generic_keeps_valid_output_unchanged():
    raw = (
        "You are performing a task with the following specifications.\n\n"
        "**Context**:\nA\n\n"
        "**Task**:\nB\n\n"
        "**Requirements**:\n- One\n\n"
        "**Output Format**:\nC\n\n"
        "**Quality Assurance**:\nD"
    )

    cleaned, changed = sanitize_generic_prompt_output(raw)

    assert changed is False
    assert cleaned == raw


def test_stream_sanitizer_drops_rules_block_across_chunk_boundaries():
    sanitizer = GenericStreamSanitizer()
    chunks = [
        "You are performing a task with the following specifications.\n"
        "**Context**:\nA\n"
        "**Quality Assurance**:\nD\nRu",
        "les:\n- Always output ALL sections.\n"
        "- Output ONLY the final authored prompt.\n",
    ]

    output = "".join(sanitizer.feed(chunk) for chunk in chunks)
    output += sanitizer.finish()

    assert "Rules:" not in output
    assert "Output ONLY the final authored prompt" not in output
    assert "**Quality Assurance**" in output
    assert sanitizer.changed is True


def test_stream_sanitizer_preserves_normal_content():
    sanitizer = GenericStreamSanitizer()
    raw = (
        "You are performing a task with the following specifications.\n"
        "**Context**:\nA\n"
        "**Task**:\nB"
    )

    output = sanitizer.feed(raw[:30]) + sanitizer.feed(raw[30:]) + sanitizer.finish()

    assert output == raw
    assert sanitizer.changed is False


def test_stream_sanitizer_preserves_incremental_chunks_without_newlines():
    sanitizer = GenericStreamSanitizer()
    chunks = ["Alpha ", "Bravo ", "Charlie"]

    output = "".join(sanitizer.feed(chunk) for chunk in chunks) + sanitizer.finish()

    assert output == "Alpha Bravo Charlie"
    assert sanitizer.changed is False


def test_stream_sanitizer_suppresses_when_marker_starts_mid_chunk():
    sanitizer = GenericStreamSanitizer()
    chunks = [
        "Before marker text. ",
        "Rules: - Always output ALL sections.",
        " Should never appear.",
    ]

    output = "".join(sanitizer.feed(chunk) for chunk in chunks) + sanitizer.finish()

    assert output == "Before marker text."
    assert sanitizer.changed is True
    assert sanitizer.reason == "rules_marker"


def test_sanitizer_does_not_mutate_non_generic_style_sections():
    raw = (
        "You are generating an image with the following specifications.\n\n"
        "**Subject**: A portrait\n"
        "**Style / Medium**: Photorealistic"
    )

    cleaned, changed = sanitize_generic_prompt_output(raw)

    assert cleaned == raw
    assert changed is False
