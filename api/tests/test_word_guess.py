import random

import pytest

from app.games import GAMES
from app.games.word_guess import LEVELS, WordGuess, is_inflected, ruled_out, score_guess
from app.words import words


def make(level: int = 3, seed: int = 1):
    game = WordGuess()
    gen = game.generate(level, random.Random(seed), set())
    return game, gen, game.initial_progress(gen.public)


def wrong_words(answer: str, n: int) -> list[str]:
    """n wrong words that can be played in order: none uses a letter already ruled out."""
    chosen: list[str] = []
    for w in words(len(answer), 1):
        if w != answer and not ruled_out(_progress(*[(c, answer) for c in chosen])) & set(w):
            chosen.append(w)
            if len(chosen) == n:
                return chosen
    raise AssertionError(f"only {len(chosen)} playable wrong words")


def test_registered():
    game = GAMES["word_guess"]
    assert isinstance(game, WordGuess)
    assert game.id == "word_guess"
    assert game.name == "Word guess"


def test_score_repeated_letters():
    assert score_guess("eerie", "speed") == ["present", "present", "miss", "miss", "miss"]


def test_score_all_hit():
    assert score_guess("crane", "crane") == ["hit"] * 5


def test_score_extra_copy_is_miss():
    # The first L is a miss: the answer's two L's are both used by hits.
    assert score_guess("lolly", "hello") == ["miss", "present", "hit", "hit", "miss"]


def test_score_length_mismatch_raises():
    with pytest.raises(ValueError):
        score_guess("cran", "crane")


def test_generate_respects_level():
    exclude = set(words(6, 1)[:500])
    gen = WordGuess().generate(7, random.Random(3), exclude)
    assert gen.public == {"length": 6, "max_guesses": 6}
    answer = gen.solution["answer"]
    assert gen.answer_key == answer
    assert answer not in exclude
    assert len(answer) == 6
    assert answer not in str(gen.public)


def test_generate_rejects_bad_level():
    for level in (0, 11):
        with pytest.raises(ValueError):
            WordGuess().generate(level, random.Random(1), set())


def test_invalid_guess_rejected():
    game, gen, progress = make()
    before = {"guesses": [dict(g) for g in progress["guesses"]]}
    for guess in ("zzzzz", "cran", "cr4ne"):
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        assert result.error
        assert result.progress == before
        assert result.mistake is False
        assert result.solved is False and result.failed is False
        assert result.feedback == {}
    assert progress == before


def test_non_string_guess_rejected():
    # Level 1 is 4 letters, so str(None) == "none" and str(True) == "true" would pass as words.
    game, gen, progress = make(level=1)
    for move in ({"guess": None}, {"guess": True}, {"guess": 12345}, {}):
        result = game.apply_move(gen.public, gen.solution, progress, move)
        assert result.error == "Letters only", move
        assert result.progress == {"guesses": []}
        assert result.mistake is False
        assert result.feedback == {}


def test_feedback_not_linked_to_progress():
    game, gen, progress = make()
    result = game.apply_move(gen.public, gen.solution, progress, {"guess": "crane"})
    assert result.feedback["marks"] == result.progress["guesses"][-1]["marks"]
    assert result.feedback["marks"] is not result.progress["guesses"][-1]["marks"]


def test_error_strings():
    game, gen, progress = make()
    def err(guess):
        return game.apply_move(gen.public, gen.solution, progress, {"guess": guess}).error
    assert err("cran") == "Use 5 letters"
    assert err("cr4ne") == "Letters only"
    assert err("zzzzz") == "Not in word list"


def test_solve_and_fail():
    game, gen, progress = make()
    answer = gen.solution["answer"]
    wrong = wrong_words(answer, 1)[0]
    p = game.apply_move(gen.public, gen.solution, progress, {"guess": wrong}).progress
    result = game.apply_move(gen.public, gen.solution, p, {"guess": answer})
    assert result.solved is True and result.failed is False
    assert result.feedback == {"marks": ["hit"] * 5}
    assert result.progress["guesses"][-1] == {"word": answer, "marks": ["hit"] * 5}
    assert game.solve_stats(gen.public, result.progress) == {"guesses": 2}
    assert game.reveal(gen.solution) == {"answer": answer}

    progress = game.initial_progress(gen.public)
    max_guesses = gen.public["max_guesses"]
    for i, guess in enumerate(wrong_words(answer, max_guesses)):
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        assert result.error is None
        assert result.solved is False
        assert result.failed is (i == max_guesses - 1)
        progress = result.progress
    assert game.solve_stats(gen.public, progress) == {"guesses": max_guesses}
    # Progress holds only the player's words and marks, never the answer.
    assert set(progress) == {"guesses"}
    assert all(set(g) == {"word", "marks"} and g["word"] != answer for g in progress["guesses"])


def test_move_after_end_rejected():
    game, gen, progress = make()
    answer = gen.solution["answer"]
    done = game.apply_move(gen.public, gen.solution, progress, {"guess": answer}).progress
    result = game.apply_move(gen.public, gen.solution, done, {"guess": answer})
    assert result.error == "Game over"
    assert result.progress == done
    assert result.mistake is False and result.solved is False and result.failed is False


def test_move_after_fail_rejected():
    game, gen, progress = make()
    answer = gen.solution["answer"]
    guesses = wrong_words(answer, gen.public["max_guesses"] + 1)
    for guess in guesses[:-1]:
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        progress = result.progress
    assert result.failed is True
    after = game.apply_move(gen.public, gen.solution, progress, {"guess": guesses[-1]})
    assert after.error == "Game over"
    assert after.progress == progress
    assert after.mistake is False and after.solved is False and after.failed is False


def test_guess_normalized():
    game, gen, progress = make()
    expected = score_guess("crane", gen.solution["answer"])
    for guess in ("CRANE", " crane "):
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        assert result.error is None
        assert result.feedback == {"marks": expected}
        assert result.progress["guesses"] == [{"word": "crane", "marks": expected}]


def test_repeated_guess_counts():
    # An anagram has no "miss", so repeating it is allowed (a repeated guess with a miss is ruled out).
    game = WordGuess()
    public, solution = {"length": 4, "max_guesses": 7}, {"answer": "most"}
    progress = game.initial_progress(public)
    for _ in range(2):
        progress = game.apply_move(public, solution, progress, {"guess": "toms"}).progress
    assert game.solve_stats(public, progress) == {"guesses": 2}


def test_is_inflected():
    for word in ("areas", "acts", "acted", "aged"):
        assert is_inflected(word) is True, word
    for word in ("house", "crane", "glass"):
        assert is_inflected(word) is False, word
    # Known false positive of the suffix heuristic: "fee" is a word (see STATUS.md "Later").
    assert is_inflected("feed") is True


def test_is_inflected_uses_injected_list():
    assert is_inflected("cats", allowed=lambda w: w == "cat") is True
    assert is_inflected("cats", allowed=lambda w: False) is False


def test_answers_skip_inflections():
    game = WordGuess()
    for seed in range(200):
        answer = game.generate(3, random.Random(seed), set()).solution["answer"]
        assert not is_inflected(answer), answer


def test_exhausted_pool_reuses():
    length, max_tier, _ = LEVELS[1]
    pool = {w for w in words(length, max_tier) if not is_inflected(w)}
    gen = WordGuess().generate(1, random.Random(5), pool)
    assert gen.solution["answer"] in pool


def _progress(*pairs):
    return {"guesses": [{"word": g, "marks": score_guess(g, a)} for g, a in pairs]}


def test_ruled_out_letters():
    assert ruled_out({"guesses": []}) == set()
    assert ruled_out(_progress(("sand", "most"), ("mops", "most"))) == {"a", "n", "d", "p"}


def test_ruled_out_repeated_letter_keeps_present_letter():
    # lolly vs hello marks one L a miss, but L is in the word, so it stays allowed
    assert ruled_out(_progress(("lolly", "hello"))) == {"y"}


def test_ruled_out_guess_rejected():
    game = WordGuess()
    public, solution = {"length": 4, "max_guesses": 7}, {"answer": "most"}
    progress = _progress(("sand", "most"), ("mops", "most"))
    result = game.apply_move(public, solution, progress, {"guess": "dots"})
    assert result.error == "D is ruled out"
    assert result.progress == progress and result.mistake is False
    assert not result.solved and not result.failed


def test_ruled_out_check_order():
    game = WordGuess()
    public, solution = {"length": 4, "max_guesses": 7}, {"answer": "most"}
    progress = _progress(("sand", "most"))

    def err(guess):
        return game.apply_move(public, solution, progress, {"guess": guess}).error
    assert err("a4") == "Letters only"
    assert err("aaaaa") == "Use 4 letters"   # length before ruled-out
    assert err("zzza") == "A is ruled out"    # ruled-out before word list
    assert err("zzzz") == "Not in word list"
    assert err("sots") is None               # S was present, still allowed (and "sots" is a word)


def test_ruled_out_reports_first_offending_letter():
    game = WordGuess()
    public, solution = {"length": 4, "max_guesses": 7}, {"answer": "most"}
    progress = _progress(("sand", "most"))
    assert game.apply_move(public, solution, progress, {"guess": "nada"}).error == "N is ruled out"
