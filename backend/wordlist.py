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
    5: frozenset(
        "apple crane flame grape plant spear actor alarm angel ankle badge baker "
        "beach berry blade board brain bread brick brush cabin cable candy cargo "
        "chain chair chalk child clock coast coral couch craft cream creek crime "
        "dance debut delay depth diner donor doubt draft dream drink earth elbow "
        "entry error event faith field floor focus force frame fruit ghost giant "
        "globe grace guide habit honor hotel image index input issue jewel judge "
        "knife layer lemon level limit lunch magic maple march match metal meter "
        "model money month mouse mouth movie nerve night noise novel nurse ocean "
        "offer olive order owner panel paper party patch pause pearl phase phone "
        "piano pilot pitch place plane plate point porch power price pride prize "
        "proof queen query quest radio range ratio reach reply river robot route "
        "sauce scale scene scope score sense shade shape shark sheet shelf shell "
        "shift shirt shock shore sight skill sleep slice slope smoke snake "
        "snack space spice stage stair state steam steel stick stock store storm "
        "story stove study stuff style sugar suite sword taste theme thing thumb "
        "tiger title toast tooth topic touch tower trade trail train trait treat "
        "trend trial trunk trust truth uncle union unity usage value video visit "
        "voice waste watch wheat wheel white woman youth".split()
    ),
    6: frozenset(
        "bright candle little planet silver window animal answer beacon bridge "
        "button camera carpet circle coffee corner cotton desert doctor engine "
        "family flower forest friend garden guitar helmet island jacket kitten "
        "ladder letter market memory monkey orange pencil person pocket screen "
        "sister summer ticket turtle winter writer anchor banner basket "
        "bottle branch castle closet dinner driver garage laptop marble mirror "
        "office parrot pepper rabbit record rocket school singer spider string "
        "temple tennis tunnel valley wallet".split()
    ),
    7: frozenset(
        "airport blanket journey lantern picture student account address balance "
        "battery bicycle captain channel chicken company country diamond dolphin "
        "factory freedom gallery hamster harmony highway holiday kitchen "
        "library machine manager morning mystery officer orchard package passage "
        "pattern payment penguin printer promise quarter rainbow science service "
        "teacher theater thunder vampire weather whisper academy brother "
        "cabinet ceiling charity concert council crystal curtain dentist "
        "display drawing element fantasy feather geology history kingdom laundry "
        "lobster luggage meeting mineral mission monster pathway "
        "peasant perfume prairie railway receipt respect shelter soldier "
        "speaker stadium subject traffic village visitor".split()
    ),
    8: frozenset(
        "building calendar elephant mountain pipeline sunlight airplane birthday "
        "business campaign carriage computer corridor daughter "
        "delivery dinosaur festival football fountain hospital industry internet "
        "language lifeboat medicine notebook painting platform railroad shoulder "
        "sidewalk solution squirrel suitcase treasure umbrella universe vacation "
        "wildlife workshop yearbook grandson mechanic textbook headline hardware "
        "location mattress notebook overtime paradise tapestry".split()
    ),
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