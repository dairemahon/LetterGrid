"""Offline word sources used by game creation and guess validation.

Answers are intentionally maintained separately from accepted guesses. The
answer lists contain curated singular words only; the broader guess lists make
the validation boundary explicit and keep gameplay independent of a network
service or third-party API.
"""

from collections.abc import Mapping
from pathlib import Path


WORD_SOURCE = Path(__file__).parent / "data" / "english_words_alpha.txt"


# The compact lists are version-controlled so tests and local gameplay remain
# deterministic. Answers are singular nouns or common singular word forms.
ANSWER_WORDS: Mapping[int, frozenset[str]] = {
    5: frozenset({"apple", "crane", "flame", "grape", "plant", "spear"}),
    6: frozenset({"bright", "candle", "little", "planet", "silver", "window"}),
    7: frozenset({"airport", "blanket", "journey", "lantern", "picture", "student"}),
    8: frozenset({"building", "calendar", "elephant", "mountain", "pipeline", "sunlight"}),
}

def _load_guess_words() -> Mapping[int, frozenset[str]]:
    """Load every alphabetic source word of a playable length for guesses."""

    if not WORD_SOURCE.exists():
        raise RuntimeError(f"Word list is missing: {WORD_SOURCE}")

    words_by_length = {length: set() for length in range(5, 9)}
    with WORD_SOURCE.open(encoding="utf-8") as source:
        for raw_word in source:
            word = raw_word.strip().lower()
            if word.isascii() and word.isalpha() and len(word) in words_by_length:
                words_by_length[len(word)].add(word)
    return {length: frozenset(words) for length, words in words_by_length.items()}


# The broad dictionary is for guesses; curated answers remain separate so
# plurals, names, and obscure entries do not become random target words.
GUESS_WORDS: Mapping[int, frozenset[str]] = _load_guess_words()


def answer_words_for(length: int) -> frozenset[str]:
    """Return eligible target words for a supported length."""

    return ANSWER_WORDS.get(length, frozenset())


def is_allowed_guess(word: str, length: int) -> bool:
    """Return whether a normalized word belongs to the configured dictionary."""

    return word in GUESS_WORDS.get(length, frozenset())