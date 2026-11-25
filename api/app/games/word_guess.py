"""Word guess: find the hidden word; each guess marks letters hit, present or miss."""

import random
from collections import Counter
from typing import Literal

from app.games.base import GameId, Generated, MoveResult
from app.words import is_allowed, is_inflected, words

Mark = Literal["hit", "present", "miss"]

FAST_MS = 60_000  # a fast solve is under a minute
FAST_MAX_GUESSES = 4  # and in at most this many guesses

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


def _limit(public: dict, progress: dict) -> int:
    """Guesses allowed: the level's max plus one per life spent on this card."""
    return public["max_guesses"] + progress.get("extra_guesses", 0)


def _over(public: dict, solution: dict, progress: dict) -> bool:
    """Solved, or failed: every guess used and not waiting for a life (a decline, or an old card)."""
    guesses = progress["guesses"]
    if guesses and guesses[-1]["word"] == solution["answer"]:
        return True
    return len(guesses) >= _limit(public, progress) and not progress.get("out_of_guesses")


def _rejected(progress: dict, error: str) -> MoveResult:
    return MoveResult(progress=progress, feedback={}, solved=False, failed=False, mistake=False, error=error)


class WordGuess:
    id: GameId = "word_guess"
    name = "Word guess"
    description = "Find the hidden word. Each guess shows which letters are in place, in the word, or not in it."
    life_kind = "extra_guess"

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
        return {"guesses": [], "extra_guesses": 0, "out_of_guesses": False}

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        if move.get("decline") is True:
            return self._decline(public, solution, progress)
        raw = move.get("guess")
        # A missing or non-string guess becomes "" so it fails the "Letters only" check.
        guess = raw.strip().lower() if isinstance(raw, str) else ""
        error = self._check(public, solution, progress, guess)
        if error:
            return _rejected(progress, error)
        marks = score_guess(guess, solution["answer"])
        guesses = [*progress["guesses"], {"word": guess, "marks": marks}]
        solved = guess == solution["answer"]
        return MoveResult(
            # Running out doesn't fail here: the card waits for a life (one more row) or a decline.
            progress={**progress, "guesses": guesses,
                      "out_of_guesses": not solved and len(guesses) >= _limit(public, progress)},
            feedback={"marks": list(marks)},
            solved=solved,
            failed=False,
            mistake=False,  # a wrong word is normal play; guesses are counted in solve_stats
        )

    def use_life(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        """A life adds one guess row, while playing or when out of guesses (then the card plays on)."""
        if _over(public, solution, progress):
            return _rejected(progress, "Game over")
        return MoveResult(
            progress={**progress, "extra_guesses": progress.get("extra_guesses", 0) + 1, "out_of_guesses": False},
            feedback={}, solved=False, failed=False, mistake=False,
        )

    def awaiting_life(self, progress: dict) -> bool:
        return progress.get("out_of_guesses", False)

    def _decline(self, public: dict, solution: dict, progress: dict) -> MoveResult:
        """No life for one more row: the card fails."""
        if _over(public, solution, progress):
            return _rejected(progress, "Game over")
        if not progress.get("out_of_guesses"):
            return _rejected(progress, "Nothing to decline")
        return MoveResult(progress={**progress, "out_of_guesses": False}, feedback={},
                          solved=False, failed=True, mistake=False)

    def _check(self, public: dict, solution: dict, progress: dict, guess: str) -> str | None:
        if progress.get("out_of_guesses"):
            return "Out of guesses"
        if _over(public, solution, progress):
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

    def is_fast_solve(self, elapsed_ms: int, stats: dict) -> bool:
        return elapsed_ms < FAST_MS and stats["guesses"] <= FAST_MAX_GUESSES

    def reveal(self, solution: dict, progress: dict) -> dict:
        return {"answer": solution["answer"]}
