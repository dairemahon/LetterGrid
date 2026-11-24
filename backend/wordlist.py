"""Offline word sources used by game creation and guess validation.

Answers are intentionally maintained separately from accepted guesses. The
answer lists contain curated singular words only; the broader guess lists make
the validation boundary explicit and keep gameplay independent of a network
service or third-party API.
"""

from collections.abc import Mapping


# The compact lists are version-controlled so tests and local gameplay remain
# deterministic. Answers are singular nouns or common singular word forms.
ANSWER_WORDS: Mapping[int, frozenset[str]] = {
    5: frozenset({"apple", "crane", "flame", "grape", "plant", "spear"}),
    6: frozenset({"bright", "candle", "little", "planet", "silver", "window"}),
    7: frozenset({"airport", "blanket", "journey", "lantern", "picture", "student"}),
    8: frozenset({"building", "calendar", "elephant", "mountain", "pipeline", "sunlight"}),
}

GUESS_WORDS: Mapping[int, frozenset[str]] = {
    length: frozenset(words)
    for length, words in {
        # Guess lists are broader than answer lists so ordinary valid words
        # can be used for deduction without becoming eligible target words.
        5: ANSWER_WORDS[5]
        | {
            "adore", "arise", "audio", "charm", "check", "chess", "cloud",
            "heart", "house", "light", "music", "peace", "quick", "share",
            "short", "smile", "sound", "stone", "table", "track", "water",
            "world", "write",
        },
        6: ANSWER_WORDS[6]
        | {
            "animal", "answer", "bright", "change", "choice", "friend",
            "health", "market", "memory", "number", "orange",
            "people", "search", "should", "simple", "spring", "strong",
            "summer", "travel", "wonder",
        },
        7: ANSWER_WORDS[7]
        | {
            "another", "because", "between", "evening", "example", "morning",
            "nothing", "present", "problem", "teacher", "thought", "through",
            "together", "welcome", "without",
        },
        8: ANSWER_WORDS[8]
        | {
            "anything", "complete", "everyone", "favorite", "question",
            "remember", "shoulder", "straight", "together", "tomorrow",
            "triangle", "whatever",
        },
    }.items()
}


def answer_words_for(length: int) -> frozenset[str]:
    """Return eligible target words for a supported length."""

    return ANSWER_WORDS.get(length, frozenset())


def is_allowed_guess(word: str, length: int) -> bool:
    """Return whether a normalized word belongs to the configured dictionary."""

    return word in GUESS_WORDS.get(length, frozenset())