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
        5: ANSWER_WORDS[5] | {"adore", "arise", "charm", "heart", "share"},
        6: ANSWER_WORDS[6] | {"animal", "friend", "market", "orange", "search"},
        7: ANSWER_WORDS[7] | {"another", "because", "evening", "morning", "teacher"},
        8: ANSWER_WORDS[8] | {"anything", "complete", "favorite", "remember", "together"},
    }.items()
}


def answer_words_for(length: int) -> frozenset[str]:
    """Return eligible target words for a supported length."""

    return ANSWER_WORDS.get(length, frozenset())


def is_allowed_guess(word: str, length: int) -> bool:
    """Return whether a normalized word belongs to the configured dictionary."""

    return word in GUESS_WORDS.get(length, frozenset())