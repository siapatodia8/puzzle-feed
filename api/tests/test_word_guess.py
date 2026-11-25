import random

import pytest

from app.games import GAMES
from app.games.word_guess import LEVELS, WordGuess, ruled_out, score_guess
from app.words import is_inflected, words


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
    before = {**progress, "guesses": [dict(g) for g in progress["guesses"]]}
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
        assert result.progress == {"guesses": [], "extra_guesses": 0, "out_of_guesses": False}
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
    assert game.reveal(gen.solution, result.progress) == {"answer": answer}
    assert game.reveal(gen.solution, {}) == {"answer": answer}  # progress is ignored

    progress = game.initial_progress(gen.public)
    assert progress == {"guesses": [], "extra_guesses": 0, "out_of_guesses": False}
    max_guesses = gen.public["max_guesses"]
    for i, guess in enumerate(wrong_words(answer, max_guesses)):
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        assert result.error is None
        assert result.solved is False
        assert result.failed is False  # running out waits for the player's choice: a life or decline
        assert result.feedback == {"marks": result.progress["guesses"][-1]["marks"]}
        assert result.progress["out_of_guesses"] is (i == max_guesses - 1)
        assert game.awaiting_life(result.progress) is (i == max_guesses - 1)
        progress = result.progress
    assert game.solve_stats(gen.public, progress) == {"guesses": max_guesses}
    # Progress holds only the player's words and marks, never the answer.
    assert set(progress) == {"guesses", "extra_guesses", "out_of_guesses"}
    assert answer not in str(progress)
    assert all(set(g) == {"word", "marks"} and g["word"] != answer for g in progress["guesses"])
    declined = game.apply_move(gen.public, gen.solution, progress, {"decline": True})
    assert declined.error is None
    assert (declined.solved, declined.failed, declined.mistake) == (False, True, False)
    assert declined.feedback == {}
    assert declined.progress["out_of_guesses"] is False
    assert declined.progress["guesses"] == progress["guesses"]
    assert game.awaiting_life(declined.progress) is False


def out_of_guesses(game, gen):
    """Progress after using every guess wrongly, waiting for a life or a decline; plus one spare wrong word."""
    progress = game.initial_progress(gen.public)
    *used, spare = wrong_words(gen.solution["answer"], gen.public["max_guesses"] + 1)
    for guess in used:
        progress = game.apply_move(gen.public, gen.solution, progress, {"guess": guess}).progress
    return progress, spare


def assert_rejected(result, progress, error):
    assert result.error == error
    assert result.progress == progress
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)


def test_life_adds_a_guess_while_playing():
    game, gen, progress = make()
    assert game.life_kind == "extra_guess"
    result = game.use_life(gen.public, gen.solution, progress, {})
    assert result.error is None
    assert result.progress == {"guesses": [], "extra_guesses": 1, "out_of_guesses": False}
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)
    progress = result.progress
    max_guesses = gen.public["max_guesses"]
    for guess in wrong_words(gen.solution["answer"], max_guesses + 1):
        result = game.apply_move(gen.public, gen.solution, progress, {"guess": guess})
        assert result.error is None
        progress = result.progress
        assert progress["out_of_guesses"] is (len(progress["guesses"]) == max_guesses + 1)


def test_waiting_for_a_life_takes_only_a_life_or_decline():
    game, gen, _ = make()
    waiting, spare = out_of_guesses(game, gen)
    assert waiting["out_of_guesses"] is True
    for guess in (spare, gen.solution["answer"], "x"):
        assert_rejected(game.apply_move(gen.public, gen.solution, waiting, {"guess": guess}), waiting, "Out of guesses")
    kept = game.use_life(gen.public, gen.solution, waiting, {})
    assert kept.error is None and kept.failed is False
    assert kept.progress["extra_guesses"] == 1 and kept.progress["out_of_guesses"] is False
    assert game.awaiting_life(kept.progress) is False
    solved = game.apply_move(gen.public, gen.solution, kept.progress, {"guess": gen.solution["answer"]})
    assert solved.solved is True and solved.error is None
    again = game.apply_move(gen.public, gen.solution, kept.progress, {"guess": spare})
    assert again.error is None and again.failed is False and again.progress["out_of_guesses"] is True


def test_decline_and_life_errors():
    game, gen, progress = make()
    assert_rejected(game.apply_move(gen.public, gen.solution, progress, {"decline": True}),
                    progress, "Nothing to decline")
    waiting, spare = out_of_guesses(game, gen)
    failed = game.apply_move(gen.public, gen.solution, waiting, {"decline": True}).progress
    for move in ({"guess": spare}, {"decline": True}):
        assert_rejected(game.apply_move(gen.public, gen.solution, failed, move), failed, "Game over")
    assert_rejected(game.use_life(gen.public, gen.solution, failed, {}), failed, "Game over")
    solved = game.apply_move(gen.public, gen.solution, progress, {"guess": gen.solution["answer"]}).progress
    assert_rejected(game.use_life(gen.public, gen.solution, solved, {}), solved, "Game over")
    assert_rejected(game.apply_move(gen.public, gen.solution, solved, {"decline": True}), solved, "Game over")


def test_old_progress_without_life_keys():
    game, gen, _ = make()
    answer = gen.solution["answer"]
    words_ = wrong_words(answer, gen.public["max_guesses"] + 1)
    old = {"guesses": []}  # a card from before lives
    result = game.apply_move(gen.public, gen.solution, old, {"guess": words_[0]})
    assert result.error is None and len(result.progress["guesses"]) == 1
    full = {"guesses": [{"word": w, "marks": score_guess(w, answer)} for w in words_[:-1]]}  # an old failed card
    assert_rejected(game.apply_move(gen.public, gen.solution, full, {"guess": words_[-1]}), full, "Game over")
    assert_rejected(game.use_life(gen.public, gen.solution, full, {}), full, "Game over")


def test_move_after_end_rejected():
    game, gen, progress = make()
    answer = gen.solution["answer"]
    done = game.apply_move(gen.public, gen.solution, progress, {"guess": answer}).progress
    result = game.apply_move(gen.public, gen.solution, done, {"guess": answer})
    assert result.error == "Game over"
    assert result.progress == done
    assert result.mistake is False and result.solved is False and result.failed is False


def test_move_after_fail_rejected():
    game, gen, _ = make()
    waiting, spare = out_of_guesses(game, gen)
    result = game.apply_move(gen.public, gen.solution, waiting, {"decline": True})
    assert result.failed is True
    progress = result.progress
    after = game.apply_move(gen.public, gen.solution, progress, {"guess": spare})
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


def test_is_fast_solve():
    game = WordGuess()
    assert game.is_fast_solve(59_999, {"guesses": 4}) is True
    assert game.is_fast_solve(59_999, {"guesses": 5}) is False
    assert game.is_fast_solve(60_000, {"guesses": 1}) is False
