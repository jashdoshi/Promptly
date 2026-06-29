"""
Sanitizers for optimized prompt output.

This module provides deterministic cleanup for leaked internal instruction text.
Current scope is generic optimizer output only.
"""

from __future__ import annotations


INTERNAL_POLICY_PHRASES = (
    "always output all sections",
    "use clear, professional, execution-oriented language",
    "do not mention questionnaires, context objects, or internal reasoning",
    "do not explain your choices",
    "output only the final authored prompt",
    "do not output headings or lines such as \"rules:\"",
)

FORBIDDEN_STREAM_MARKERS: tuple[tuple[str, str], ...] = (
    ("rules:", "rules_marker"),
    ("**rules**", "rules_marker"),
    ("instruction-only rules", "policy_line"),
    ("instruction only rules", "policy_line"),
    ("always output all sections", "policy_line"),
    (
        "do not mention questionnaires, context objects, or internal reasoning",
        "policy_line",
    ),
    ("do not explain your choices", "policy_line"),
    ("output only the final authored prompt", "policy_line"),
)

MAX_FORBIDDEN_MARKER_LEN = max(len(marker) for marker, _ in FORBIDDEN_STREAM_MARKERS)


def _normalize_newlines(text: str) -> str:
    return text.replace("\r\n", "\n").replace("\r", "\n")


def _is_rules_marker_line(stripped_line: str) -> bool:
    lower = stripped_line.lower()
    return (
        lower == "rules"
        or lower.startswith("rules:")
        or lower == "**rules**"
        or lower.startswith("**rules**:")
    )


def _is_instruction_heading_line(stripped_line: str) -> bool:
    lower = stripped_line.lower()
    return (
        lower.startswith("instruction-only rules")
        or lower.startswith("instruction only rules")
    )


def _contains_policy_phrase(stripped_line: str) -> bool:
    lower = stripped_line.lower()
    return any(phrase in lower for phrase in INTERNAL_POLICY_PHRASES)


def _is_policy_line(stripped_line: str) -> bool:
    if not stripped_line:
        return False
    if not _contains_policy_phrase(stripped_line):
        return False

    lower = stripped_line.lower()
    return (
        stripped_line.startswith("-")
        or lower.startswith("do not ")
        or lower.startswith("always ")
        or lower.startswith("use ")
        or lower.startswith("output ")
    )


def detect_generic_sanitization_reason(text: str) -> str | None:
    """
    Best-effort reason detection for cleanup logging.
    """
    normalized = _normalize_newlines(text)
    for line in normalized.split("\n"):
        stripped = line.strip()
        if _is_rules_marker_line(stripped):
            return "rules_marker"
        if _is_instruction_heading_line(stripped) or _is_policy_line(stripped):
            return "policy_line"
    return None


def sanitize_generic_prompt_output(text: str) -> tuple[str, bool]:
    """
    Deterministically sanitize generic optimized prompt output.

    Behavior:
    - Normalizes newlines.
    - Truncates content starting at the first `Rules:` marker.
    - Removes leaked internal policy lines if they appear without a rules marker.
    - Trims trailing whitespace/newline noise.
    """
    normalized = _normalize_newlines(text)
    changed = normalized != text

    sanitized_lines: list[str] = []
    for line in normalized.split("\n"):
        stripped = line.strip()

        if _is_rules_marker_line(stripped):
            changed = True
            break

        if _is_instruction_heading_line(stripped):
            changed = True
            continue

        if _is_policy_line(stripped):
            changed = True
            continue

        sanitized_lines.append(line)

    sanitized = "\n".join(sanitized_lines).rstrip()
    if sanitized != normalized:
        changed = True
    return sanitized, changed


class GenericStreamSanitizer:
    """
    Incremental line-based sanitizer for generic optimize streaming output.
    """

    def __init__(self):
        self._carry = ""
        self._suppress_remainder = False
        self.changed = False
        self.reason: str | None = None

    def feed(self, delta: str) -> str:
        """
        Feed a stream chunk and return sanitized incremental output.
        """
        if not delta:
            return ""

        normalized = _normalize_newlines(delta)
        if normalized != delta:
            self.changed = True

        if self._suppress_remainder:
            if normalized.strip():
                self.changed = True
            return ""

        text = f"{self._carry}{normalized}"
        self._carry = ""

        marker_index, marker_reason = _find_first_forbidden_marker(text)
        if marker_index is not None:
            self._suppress_remainder = True
            self.changed = True
            if self.reason is None:
                self.reason = marker_reason
            safe_prefix = text[:marker_index].rstrip()
            if safe_prefix != text[:marker_index]:
                self.changed = True
            return safe_prefix

        holdback = min(len(text), MAX_FORBIDDEN_MARKER_LEN - 1)
        if holdback <= 0:
            return text

        emit = text[:-holdback]
        self._carry = text[-holdback:]
        return emit

    def finish(self) -> str:
        """
        Flush any buffered tail content at stream end.
        """
        if not self._carry:
            return ""

        if self._suppress_remainder:
            self._carry = ""
            return ""

        tail = self._carry
        self._carry = ""

        marker_index, marker_reason = _find_first_forbidden_marker(tail)
        if marker_index is not None:
            self.changed = True
            if self.reason is None:
                self.reason = marker_reason
            tail = tail[:marker_index]

        trimmed_tail = tail.rstrip()
        if trimmed_tail != tail:
            self.changed = True
        return trimmed_tail


def _find_first_forbidden_marker(text: str) -> tuple[int | None, str | None]:
    lower = text.lower()
    best_index: int | None = None
    best_reason: str | None = None
    for marker, reason in FORBIDDEN_STREAM_MARKERS:
        idx = lower.find(marker)
        if idx < 0:
            continue
        if best_index is None or idx < best_index:
            best_index = idx
            best_reason = reason
    return best_index, best_reason
