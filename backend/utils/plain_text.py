"""Strip common Markdown-like syntax for plain-text UI display."""
import re


def strip_markdown_like_to_plain(text: str) -> str:
    if not text:
        return ""
    s = text.replace("\r\n", "\n")
    # Drop fenced code wrappers; keep inner lines
    s = re.sub(r"```\w*\n?", "", s)
    s = s.replace("```", "")
    # ATX headings
    s = re.sub(r"^#{1,6}\s+", "", s, flags=re.MULTILINE)
    # Inline code
    s = re.sub(r"`([^`]+)`", r"\1", s)
    # Bold / strong (repeat for nested patterns)
    for _ in range(6):
        prev = s
        s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
        s = re.sub(r"__([^_]+)__", r"\1", s)
        if s == prev:
            break
    # List markers at line start → bullet character
    s = re.sub(r"^(\s*)[\*\-]\s+", r"\1• ", s, flags=re.MULTILINE)
    # Remaining single *italic* (not bullets)
    s = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"\1", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()
