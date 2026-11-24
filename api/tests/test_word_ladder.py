import random
import time

import pytest

from app.games import GAMES, word_ladder
from app.games.word_ladder import (
    LEVELS,
    WordLadder,
    bfs_distances,
    build_graph,
    full_graph,
    shortest_path,
)
from app.words import is_allowed


def make(level: int = 3, seed: int = 1):
    game = WordLadder()
    gen = game.generate(level, random.Random(seed), set())
    return game, gen, game.initial_progress(gen.public)


def one_letter_off(a: str, b: str) -> bool:
    return len(a) == len(b) and sum(x != y for x, y in zip(a, b)) == 1


def play(game, gen, progress, *moves):
    """Apply moves in order, carrying progress forward; return the last result."""
    result = None
    for move in moves:
        result = game.apply_move(gen.public, gen.solution, progress, move)
        assert result.error is None, (move, result.error)
        progress = result.progress
    return result


def assert_rejected(result, progress, error):
    assert result.error == error
    assert result.progress == progress
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)


def test_registered():
    game = GAMES["word_ladder"]
    assert isinstance(game, WordLadder)
    assert game.id == "word_ladder"
    assert game.name == "Word ladder"
    assert game.description


def test_graph_neighbors():
    assert build_graph(["cold", "cord", "card", "warm"])["cold"] == ["cord"]


def test_bfs():
    g = build_graph(["cold", "cord", "card", "warm"])
    assert bfs_distances(g, "cold") == {"cold": 0, "cord": 1, "card": 2}


def test_shortest_path_prefers_common_words():
    # Two routes of length 2 from cat to cog: via cot (rank 0) or via cag (rank 3).
    g = build_graph(["cat", "cot", "cag", "cog"])
    ranks = {"cat": 0, "cot": 0, "cag": 3, "cog": 0}
    assert shortest_path(g, "cat", "cog", ranks.__getitem__) == ["cat", "cot", "cog"]
    ranks["cot"] = 3
    ranks["cag"] = 0
    assert shortest_path(g, "cat", "cog", ranks.__getitem__) == ["cat", "cag", "cog"]


def test_shortest_path_ties_alphabetical():
    g = build_graph(["cat", "cot", "cag", "cog"])
    assert shortest_path(g, "cat", "cog", lambda w: 0) == ["cat", "cag", "cog"]


def test_every_level_generates_fast():
    for level, (length, path_length, _) in LEVELS.items():
        for seed in (1, 2, 3):
            began = time.perf_counter()
            gen = WordLadder().generate(level, random.Random(seed), set())
            assert time.perf_counter() - began < 2, (level, seed)
            public = gen.public
            assert set(public) == {"start", "target", "length", "par"}
            assert public["length"] == length
            assert len(public["start"]) == len(public["target"]) == length
            assert public["par"] >= 1
            if level <= 5:
                assert public["par"] == path_length, (level, seed)
            assert gen.answer_key == f"{public['start']}-{public['target']}"


def test_par_is_true_minimum():
    for level in (1, 6, 10):
        gen = WordLadder().generate(level, random.Random(7), set())
        start, target, par = gen.public["start"], gen.public["target"], gen.public["par"]
        assert bfs_distances(full_graph(len(start)), start)[target] == par
        path = gen.solution["path"]
        assert path[0] == start and path[-1] == target
        assert len(path) - 1 == par
        assert all(one_letter_off(a, b) for a, b in zip(path, path[1:]))
        assert all(is_allowed(w) for w in path)


def test_deterministic():
    a = WordLadder().generate(8, random.Random(5), set())
    b = WordLadder().generate(8, random.Random(5), set())
    assert a == b


def test_exclude_skips_pair():
    first = WordLadder().generate(4, random.Random(11), set())
    again = WordLadder().generate(4, random.Random(11), {first.answer_key})
    assert again.answer_key != first.answer_key
    assert again.public["par"] == LEVELS[4][1]


@pytest.fixture
def tiny(monkeypatch):
    """Chain cat-cot-cog-dog-dig; only cat, cot and dig can be start or target.

    Pool distances: cat-cot 1, cot-dig 3, cat-dig 4 (no pool pair is 2 apart).
    """
    graph = build_graph(["cat", "cot", "cog", "dog", "dig"])
    monkeypatch.setattr(word_ladder, "full_graph", lambda length: graph)
    monkeypatch.setattr(word_ladder, "_pool", lambda length, max_tier: ("cat", "cot", "dig"))

    def level(path_length: int) -> int:
        monkeypatch.setitem(LEVELS, 1, (3, path_length, 1))
        return 1

    return level


def test_fallback_picks_closest_distance(tiny):
    # No pair is 2 apart; 1 and 3 are equally close, and the shorter one wins (the farthest would be 4).
    for seed in range(5):
        gen = WordLadder().generate(tiny(2), random.Random(seed), set())
        assert gen.public["par"] == 1, seed
        assert gen.answer_key in {"cat-cot", "cot-cat"}
        assert len(gen.solution["path"]) - 1 == 1


def test_fallback_reuses_excluded_exact_pair(tiny):
    # The only pairs 3 apart are cot-dig and dig-cot; with both excluded, one is reused.
    gen = WordLadder().generate(tiny(3), random.Random(1), {"cot-dig", "dig-cot"})
    assert gen.answer_key in {"cot-dig", "dig-cot"}
    assert gen.public["par"] == 3


def test_fallback_impossible_path_length(monkeypatch):
    monkeypatch.setitem(LEVELS, 10, (5, 99, 2))
    began = time.perf_counter()
    gen = WordLadder().generate(10, random.Random(1), set())
    assert time.perf_counter() - began < 2
    par, path = gen.public["par"], gen.solution["path"]
    assert par >= 1
    assert len(path) - 1 == par
    assert path[0] == gen.public["start"] and path[-1] == gen.public["target"]
    assert all(one_letter_off(a, b) for a, b in zip(path, path[1:]))
    assert all(is_allowed(w) for w in path)


def test_generate_rejects_bad_level():
    for level in (0, 11):
        with pytest.raises(ValueError):
            WordLadder().generate(level, random.Random(1), set())


def test_initial_progress():
    game, gen, progress = make()
    assert progress == {"path": [gen.public["start"]], "undo_used": False}


def test_valid_step_extends_path():
    game, gen, progress = make()
    step = gen.solution["path"][1]
    result = game.apply_move(gen.public, gen.solution, progress, {"word": f"  {step.upper()} "})
    assert result.error is None
    assert result.progress == {"path": [gen.public["start"], step], "undo_used": False}
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)


def test_errors():
    game, gen, progress = make()  # level 3: four letters
    start = gen.public["start"]
    two_off = next(w for w in full_graph(4)
                   if is_allowed(w) and sum(x != y for x, y in zip(w, start)) == 2)
    cases = [
        ({}, "Letters only"),
        ({"word": 42}, "Letters only"),
        ({"word": "ab1d"}, "Letters only"),
        ({"word": "café"}, "Letters only"),
        ({"word": "cat"}, "Use 4 letters"),
        ({"word": "zzzq"}, "Not in word list"),
        ({"word": two_off}, "You can only change one letter at a time"),
        ({"word": start}, "You can only change one letter at a time"),
    ]
    for move, error in cases:
        result = game.apply_move(gen.public, gen.solution, progress, move)
        assert_rejected(result, progress, error)


def test_repeated_word_accepted():
    game, gen, progress = make()
    start, step = gen.solution["path"][:2]
    result = play(game, gen, progress, {"word": step}, {"word": start})
    assert result.progress["path"] == [start, step, start]
    assert result.solved is False


def test_game_over_after_solve():
    game, gen, progress = make()
    solved = play(game, gen, progress, *({"word": w} for w in gen.solution["path"][1:]))
    after = solved.progress
    for move in ({"word": gen.solution["path"][-2]}, {"undo": True}):
        assert_rejected(game.apply_move(gen.public, gen.solution, after, move), after, "Game over")


def test_undo():
    game, gen, progress = make()
    start, step = gen.solution["path"][:2]
    assert_rejected(game.apply_move(gen.public, gen.solution, progress, {"undo": True}),
                    progress, "Nothing to undo")
    stepped = play(game, gen, progress, {"word": step}).progress
    undone = game.apply_move(gen.public, gen.solution, stepped, {"undo": True})
    assert undone.error is None
    assert undone.progress == {"path": [start], "undo_used": True}
    assert (undone.solved, undone.failed, undone.mistake) == (False, False, False)
    # Undo is spent: both a second undo and an undo on [start] say so.
    assert_rejected(game.apply_move(gen.public, gen.solution, undone.progress, {"undo": True}),
                    undone.progress, "You already used your undo")
    again = play(game, gen, undone.progress, {"word": step}).progress
    assert_rejected(game.apply_move(gen.public, gen.solution, again, {"undo": True}),
                    again, "You already used your undo")


def test_solve():
    game, gen, progress = make(level=5, seed=3)
    result = play(game, gen, progress, *({"word": w} for w in gen.solution["path"][1:]))
    assert result.solved is True
    assert result.failed is False
    par = gen.public["par"]
    assert game.solve_stats(gen.public, result.progress) == {"steps": par, "par": par}
    assert game.reveal(gen.solution) == {"path": gen.solution["path"]}
