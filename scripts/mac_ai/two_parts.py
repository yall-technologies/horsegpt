"""Puts what belongs to one question next to that question, so the model remembers the rest of the instructions.

The app sends its instructions in two parts with a set line between them (web/src/core/ai/question-part.ts). The model
program keeps what it has read up to the end of the instructions. When that part is the same every time, it is read
once instead of every time."""

SPLIT = "\n\n=== For this question only ===\n"
NOTES = "Notes from HorseGPT for this question. The member did not write them:\n"
ASKED = "\n\nThe member's question:\n"


def two_parts(messages: object) -> object:
    if not isinstance(messages, list) or not messages or not isinstance(messages[0], dict):
        return messages
    first, *rest = messages
    system = first.get("content")
    if first.get("role") != "system" or not isinstance(system, str) or SPLIT not in system:
        return messages
    always, notes = system.split(SPLIT, 1)
    asked = max((i for i, m in enumerate(rest) if isinstance(m, dict) and m.get("role") == "user"), default=None)
    if asked is None:
        return messages
    before, words = NOTES + notes + ASKED, rest[asked].get("content")
    joined = before + words if isinstance(words, str) else [{"type": "text", "text": before}, *(words or [])]
    rest[asked] = {**rest[asked], "content": joined}
    return [{**first, "content": always}, *rest]
