"""Word guess: find the hidden word; each guess marks letters hit, present or miss."""

import random
from collections import Counter
from collections.abc import Callable
from typing import Literal

from app.games.base import GameId, Generated, MoveResult
from app.words import is_allowed, words

Mark = Literal["hit", "present", "miss"]

# level: (length, max_tier, max_guesses)
LEVELS: dict[int, tuple[int, int, int]] = {
    1: (4, 1, 7), 2: (4, 1, 6), 3: (5, 1, 6), 4: (5, 2, 6), 5: (5, 3, 6),
    6: (5, 3, 5), 7: (6, 1, 6), 8: (6, 2, 6), 9: (6, 3, 6), 10: (6, 3, 5),
}


def score_guess(guess: str, answer: str) -> list[Mark]:
    """Two passes: exact hits first, then "present" only from the answer's unused letters."""
    if len(guess) != len(answer):
        raise ValueError(f"guess and answer lengths differ: {len(guess)} != {len(answer)}")
    marks: list[Mark] = ["miss"] * len(guess)
    left = Counter(a for g, a in zip(guess, answer) if g != a)
    for i, (g, a) in enumerate(zip(guess, answer)):
        if g == a:
            marks[i] = "hit"
    for i, g in enumerate(guess):
        if marks[i] == "miss" and left[g] > 0:
            marks[i] = "present"
            left[g] -= 1
    return marks


def is_inflected(word: str, allowed: Callable[[str], bool] = is_allowed) -> bool:
    """True if `word` looks like a plural or an -ed past form of another word.

    A suffix heuristic with known false positives (e.g. "feed", because "fee" is a word);
    see STATUS.md "Later". Used only to keep such words out of the answer pool.
    """
    if word.endswith("s") and not word.endswith("ss"):
        if allowed(word[:-1]) or (word.endswith("es") and allowed(word[:-2])):
            return True
    if word.endswith("ed"):
        if allowed(word[:-2]) or allowed(word[:-1]):
            return True
        if len(word) > 4 and word[-3] == word[-4] and allowed(word[:-3]):
            return True
    return False


def answer_pool(level: int) -> list[str]:
    """Possible answers for `level`: its words minus plural and -ed forms."""
    if level not in LEVELS:
        raise ValueError(f"level must be 1..10, got {level}")
    length, max_tier, _ = LEVELS[level]
    return [w for w in words(length, max_tier) if not is_inflected(w)]


def ruled_out(progress: dict) -> set[str]:
    """Letters marked "miss" in some guess and never "hit" or "present" in any guess so far."""
    missed: set[str] = set()
    in_word: set[str] = set()
    for guess in progress["guesses"]:
        for letter, mark in zip(guess["word"], guess["marks"]):
            (missed if mark == "miss" else in_word).add(letter)
    return missed - in_word


class WordGuess:
    id: GameId = "word_guess"
    name = "Word guess"
    description = "Find the hidden word. Each guess shows which letters are in place, in the word, or not in it."

    def generate(self, level: int, rng: random.Random, exclude: set[str]) -> Generated:
        pool = answer_pool(level)
        fresh = [w for w in pool if w not in exclude]
        answer = rng.choice(fresh or pool)  # reuse answers rather than run out
        length, _, max_guesses = LEVELS[level]
        return Generated(
            public={"length": length, "max_guesses": max_guesses},
            solution={"answer": answer},
            answer_key=answer,
        )

    def initial_progress(self, public: dict) -> dict:
        return {"guesses": []}

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        raw = move.get("guess")
        # A missing or non-string guess becomes "" so it fails the "Letters only" check.
        guess = raw.strip().lower() if isinstance(raw, str) else ""
        error = self._check(public, solution, progress, guess)
        if error:
            return MoveResult(progress=progress, feedback={}, solved=False, failed=False,
                              mistake=False, error=error)
        marks = score_guess(guess, solution["answer"])
        guesses = [*progress["guesses"], {"word": guess, "marks": marks}]
        solved = guess == solution["answer"]
        return MoveResult(
            progress={"guesses": guesses},
            feedback={"marks": list(marks)},
            solved=solved,
            failed=not solved and len(guesses) >= public["max_guesses"],
            mistake=False,  # a wrong word is normal play; guesses are counted in solve_stats
        )

    def _check(self, public: dict, solution: dict, progress: dict, guess: str) -> str | None:
        guesses = progress["guesses"]
        if (guesses and guesses[-1]["word"] == solution["answer"]) or len(guesses) >= public["max_guesses"]:
            return "Game over"
        if not guess.isascii() or not guess.isalpha():
            return "Letters only"
        if len(guess) != public["length"]:
            return f"Use {public['length']} letters"
        gone = ruled_out(progress)
        for letter in guess:
            if letter in gone:
                return f"{letter.upper()} is ruled out"
        if not is_allowed(guess):
            return "Not in word list"
        return None

    def solve_stats(self, public: dict, progress: dict) -> dict:
        return {"guesses": len(progress["guesses"])}

    def reveal(self, solution: dict) -> dict:
        return {"answer": solution["answer"]}
