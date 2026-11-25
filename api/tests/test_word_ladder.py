import random
import time

import pytest

from app.games import GAMES, word_ladder
from app.games.word_ladder import (
    LEVELS,
    MAX_PATH,
    WordLadder,
    bfs_distances,
    build_graph,
    common_graph,
    count_shortest_paths,
    full_graph,
    shortest_path,
)
from app.words import allowed_words, is_allowed, words


def make(level: int = 3, seed: int = 1):
    game = WordLadder()
    gen = game.generate(level, random.Random(seed), set())
    return game, gen, game.initial_progress(gen.public)


def one_letter_off(a: str, b: str) -> bool:
    return len(a) == len(b) and sum(x != y for x, y in zip(a, b)) == 1


def all_different(a: str, b: str) -> bool:
    """Start and target share no letter in the same spot."""
    return len(a) == len(b) and all(x != y for x, y in zip(a, b))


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


def test_count_shortest_paths():
    diamond = build_graph(["cat", "cot", "cag", "cog"])  # cat-cot-cog and cat-cag-cog
    assert count_shortest_paths(diamond, "cat", "cog") == 2
    assert count_shortest_paths(diamond, "cat", "cot") == 1
    assert count_shortest_paths(diamond, "cat", "cat") == 1
    chain = build_graph(["cat", "cot", "cog", "dog", "zzz"])
    assert count_shortest_paths(chain, "cat", "dog") == 1
    assert count_shortest_paths(chain, "cat", "zzz") == 0


def test_levels_table():
    assert LEVELS == {
        1: (3, 3, 1), 2: (3, 4, 1), 3: (4, 4, 1), 4: (4, 5, 1), 5: (4, 5, 2),
        6: (4, 6, 2), 7: (5, 5, 1), 8: (5, 6, 1), 9: (5, 6, 2), 10: (5, 7, 2),
    }
    # Start and target differ in every letter, so par can never be below the word length.
    assert all(path_length >= length for length, path_length, _ in LEVELS.values())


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
            assert public["par"] == path_length, (level, seed)
            assert gen.answer_key == "-".join(sorted([public["start"], public["target"]]))


def test_start_and_target_differ_in_every_letter():
    for level in LEVELS:
        for seed in range(8):
            public = WordLadder().generate(level, random.Random(seed), set()).public
            assert all_different(public["start"], public["target"]), (level, seed, public)


def test_par_and_path_use_common_words():
    for level in (1, 6, 10):
        length, _, max_tier = LEVELS[level]
        gen = WordLadder().generate(level, random.Random(7), set())
        start, target, par = gen.public["start"], gen.public["target"], gen.public["par"]
        graph = common_graph(length, max_tier)
        assert bfs_distances(graph, start)[target] == par
        path = gen.solution["path"]
        assert path[0] == start and path[-1] == target
        assert len(path) - 1 == par
        assert all(one_letter_off(a, b) for a, b in zip(path, path[1:]))
        assert set(path) <= set(words(length, max_tier))
        assert gen.solution["shortest_count"] == count_shortest_paths(graph, start, target) >= 1


def test_deterministic():
    a = WordLadder().generate(8, random.Random(5), set())
    b = WordLadder().generate(8, random.Random(5), set())
    assert a == b


def test_exclude_skips_pair():
    first = WordLadder().generate(4, random.Random(11), set())
    again = WordLadder().generate(4, random.Random(11), {first.answer_key})
    assert again.answer_key != first.answer_key
    # The key ignores direction, so the reverse pair is excluded too.
    assert {again.public["start"], again.public["target"]} != {first.public["start"], first.public["target"]}
    assert again.public["par"] == LEVELS[4][1]
    assert all_different(again.public["start"], again.public["target"])


@pytest.fixture
def tiny(monkeypatch):
    """Chain cat-cot-cog-dog-dig; only cat, cot and dig can be start or target.

    Pool distances: cat-cot 1, cot-dig 3, cat-dig 4. cat and cot share C and T, so they never pair up:
    the only start/target pairs are cot-dig (3) and cat-dig (4).
    """
    def level(path_length: int, common=("cat", "cot", "cog", "dog", "dig"), pool=("cat", "cot", "dig")) -> int:
        graph = build_graph(common)
        monkeypatch.setattr(word_ladder, "common_graph", lambda length, max_tier: graph)
        monkeypatch.setattr(word_ladder, "_pool", lambda length, max_tier: pool)
        monkeypatch.setitem(LEVELS, 1, (3, path_length, 1))
        return 1

    return level


def test_fallback_picks_closest_distance(tiny):
    # Nothing is 2 apart. cat-cot is 1 apart but shares letters in place, so the closest allowed pair is cot-dig.
    for seed in range(5):
        gen = WordLadder().generate(tiny(2), random.Random(seed), set())
        assert gen.public["par"] == 3, seed
        assert gen.answer_key == "cot-dig"
        assert len(gen.solution["path"]) - 1 == 3


def test_fallback_tie_takes_the_shorter(tiny):
    # Extends the chain dig-dim-aim. Pairs: cot-dig 3 and cot-aim 5 (dig-aim share the I); none is 4.
    # 3 and 5 are equally close to 4, and the shorter one wins.
    level = tiny(4, common=("cat", "cot", "cog", "dog", "dig", "dim", "aim"), pool=("cot", "dig", "aim"))
    for seed in range(5):
        gen = WordLadder().generate(level, random.Random(seed), set())
        assert (gen.answer_key, gen.public["par"]) == ("cot-dig", 3), seed


def test_no_all_different_pair_raises(tiny):
    # cat and cot share C and T: no start/target pair exists at all.
    with pytest.raises(RuntimeError):
        WordLadder().generate(tiny(1, pool=("cat", "cot")), random.Random(1), set())


def test_fallback_reuses_excluded_exact_pair(tiny):
    # The only pair 3 apart is cot/dig (either way round); with it excluded, it is reused.
    gen = WordLadder().generate(tiny(3), random.Random(1), {"cot-dig"})
    assert gen.answer_key == "cot-dig"
    assert gen.public["par"] == 3


def test_fallback_never_reuses_a_pair_sharing_a_letter(tiny):
    # cat-cog is the only pair 2 apart, but it shares the C (and is excluded too): it is neither picked nor reused.
    # cog-dig share the G, so the only allowed pair is cat-dig, 4 apart.
    level = tiny(2, pool=("cat", "cog", "dig"))
    for seed in range(5):
        gen = WordLadder().generate(level, random.Random(seed), {"cat-cog"})
        assert (gen.answer_key, gen.public["par"]) == ("cat-dig", 4), seed


def test_answer_key_ignores_direction(tiny):
    level = tiny(3, pool=("cot", "dig"))
    gens = [WordLadder().generate(level, random.Random(seed), set()) for seed in range(10)]
    assert {g.public["start"] for g in gens} == {"cot", "dig"}  # both directions occur
    assert {g.answer_key for g in gens} == {"cot-dig"}


def test_rare_words_can_beat_par(tiny):
    # Common route cat-bat-bag-bog-dog is 4 steps; cot and cog are allowed but not common: cat-cot-cog-dog is 3.
    common = ("cat", "bat", "bag", "bog", "dog")
    level = tiny(4, common=common, pool=("cat", "dog"))
    game = WordLadder()
    gen = game.generate(level, random.Random(1), set())
    assert (gen.public["start"], gen.public["par"]) == ("cat", 4)  # seed 1 starts at cat
    assert gen.solution == {"path": shortest_path(build_graph(common), "cat", "dog", lambda w: 0),
                            "shortest_count": 1}
    result = play(game, gen, game.initial_progress(gen.public), {"word": "cot"}, {"word": "cog"}, {"word": "dog"})
    assert result.solved is True
    assert game.solve_stats(gen.public, result.progress) == {"steps": 3, "par": 4}


def test_rare_word_step_accepted():
    game, gen, progress = make(level=1, seed=4)
    start = gen.public["start"]
    common = set(words(3, LEVELS[1][2]))
    rare = next(w for w in allowed_words(3) if w not in common and one_letter_off(w, start))
    result = game.apply_move(gen.public, gen.solution, progress, {"word": rare})
    assert result.error is None
    assert result.progress["path"] == [start, rare]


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
    assert all_different(gen.public["start"], gen.public["target"])


def test_generate_rejects_bad_level():
    for level in (0, 11):
        with pytest.raises(ValueError):
            WordLadder().generate(level, random.Random(1), set())


def test_initial_progress():
    game, gen, progress = make()
    assert progress == {"path": [gen.public["start"]]}


def test_valid_step_extends_path():
    game, gen, progress = make()
    step = gen.solution["path"][1]
    result = game.apply_move(gen.public, gen.solution, progress, {"word": f"  {step.upper()} "})
    assert result.error is None
    assert result.progress == {"path": [gen.public["start"], step]}
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)


def test_errors():
    game, gen, progress = make()  # level 3: four letters
    start = gen.public["start"]
    two_off = next(w for w in allowed_words(4) if sum(x != y for x, y in zip(w, start)) == 2)
    cases = [
        ({}, "Letters only"),
        ({"word": 42}, "Letters only"),
        ({"word": "ab1d"}, "Letters only"),
        ({"word": "café"}, "Letters only"),
        ({"word": "cat"}, "Use 4 letters"),
        ({"word": "zzzq"}, "Not in word list"),
        ({"word": two_off}, "Not one letter different"),
        ({"word": start}, "Not one letter different"),
    ]
    for move, error in cases:
        result = game.apply_move(gen.public, gen.solution, progress, move)
        assert_rejected(result, progress, error)


def test_path_cap():
    game, gen, progress = make()
    start, step = gen.solution["path"][:2]
    assert MAX_PATH == 40
    almost = {"path": [start, step] * 19 + [start]}  # 39 words
    full = play(game, gen, almost, {"word": step}).progress
    assert len(full["path"]) == 40
    for move in ({"word": start}, {"word": 42}):  # checked before the format checks
        assert_rejected(game.apply_move(gen.public, gen.solution, full, move), full, "Too many steps")
    undone = game.use_life(gen.public, gen.solution, full, {})  # a life's undo still works at the cap
    assert undone.error is None
    assert len(undone.progress["path"]) == 39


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
    assert_rejected(game.apply_move(gen.public, gen.solution, after, {"word": gen.solution["path"][-2]}),
                    after, "Game over")
    assert_rejected(game.use_life(gen.public, gen.solution, after, {}), after, "Game over")


def test_free_undo_is_gone():
    game, gen, progress = make()
    stepped = play(game, gen, progress, {"word": gen.solution["path"][1]}).progress
    # {"undo": true} is no longer a move: it has no word, so it fails the word checks.
    assert_rejected(game.apply_move(gen.public, gen.solution, stepped, {"undo": True}), stepped, "Letters only")


def test_life_undoes_the_last_word_every_time():
    game, gen, progress = make()
    assert game.life_kind == "undo"
    start, step = gen.solution["path"][:2]
    assert_rejected(game.use_life(gen.public, gen.solution, progress, {}), progress, "Nothing to undo")
    stepped = play(game, gen, progress, {"word": step}, {"word": start}, {"word": step}).progress
    path = stepped["path"]
    for left in (3, 2, 1):  # several lives on one card: each undoes one more word
        undone = game.use_life(gen.public, gen.solution, stepped, {})
        assert undone.error is None
        assert undone.progress == {"path": path[:left]}
        assert undone.feedback == {}
        assert (undone.solved, undone.failed, undone.mistake) == (False, False, False)
        stepped = undone.progress
    assert_rejected(game.use_life(gen.public, gen.solution, stepped, {}), stepped, "Nothing to undo")
    assert game.awaiting_life(stepped) is False


def test_old_progress_with_undo_used_still_plays():
    game, gen, _ = make()
    start, step = gen.solution["path"][:2]
    old = {"path": [start, step], "undo_used": True}  # a card from before lives
    undone = game.use_life(gen.public, gen.solution, old, {})
    assert undone.error is None and undone.progress["path"] == [start]
    assert play(game, gen, undone.progress, {"word": step}).progress["path"] == [start, step]


def test_solve():
    game, gen, progress = make(level=5, seed=3)
    result = play(game, gen, progress, *({"word": w} for w in gen.solution["path"][1:]))
    assert result.solved is True
    assert result.failed is False
    par = gen.public["par"]
    assert game.solve_stats(gen.public, result.progress) == {"steps": par, "par": par}
    assert game.reveal(gen.solution, result.progress) == {"path": gen.solution["path"],
                                                          "shortest_count": gen.solution["shortest_count"]}


def assert_from_last(reveal, last, target):
    """from_last is a shortest path last..target over all allowed words."""
    from_last = reveal["from_last"]
    assert from_last["word"] == last
    path = from_last["path"]
    assert path[0] == last and path[-1] == target
    assert all(one_letter_off(a, b) for a, b in zip(path, path[1:]))
    assert all(is_allowed(w) for w in path)
    assert len(path) - 1 == bfs_distances(full_graph(len(last)), last)[target]


def test_full_graph_has_every_allowed_word():
    graph = full_graph(4)
    assert set(graph) == set(allowed_words(4)) | set(words(4, 3))
    assert full_graph(4) is graph  # built once per length


def test_reveal_without_moves_has_no_from_last():
    game, gen, progress = make()
    expected = {"path": gen.solution["path"], "shortest_count": gen.solution["shortest_count"]}
    assert game.reveal(gen.solution, progress) == expected
    assert game.reveal(gen.solution, {}) == expected  # missing progress counts as the start
    assert game.reveal(gen.solution, {"path": []}) == expected
    stepped = play(game, gen, progress, {"word": gen.solution["path"][1]}).progress
    undone = game.use_life(gen.public, gen.solution, stepped, {}).progress
    assert game.reveal(gen.solution, undone) == expected  # undid back to the start


def test_reveal_from_last_word():
    game, gen, progress = make(level=5, seed=3)
    step = gen.solution["path"][1]
    reveal = game.reveal(gen.solution, play(game, gen, progress, {"word": step}).progress)
    assert reveal["path"] == gen.solution["path"]
    assert reveal["shortest_count"] == gen.solution["shortest_count"]
    assert_from_last(reveal, step, gen.public["target"])


def test_reveal_from_rare_last_word():
    game, gen, progress = make(level=1, seed=0)
    start = gen.public["start"]
    # Allowed but in no tier at all, so it is in no level's common graph.
    rare = next(w for w in allowed_words(3) if w not in set(words(3, 3)) and one_letter_off(w, start))
    progress = play(game, gen, progress, {"word": rare}).progress
    assert_from_last(game.reveal(gen.solution, progress), rare, gen.public["target"])


def test_reveal_dead_end(monkeypatch):
    # cat-cot can't reach dog-dig.
    monkeypatch.setattr(word_ladder, "full_graph", lambda length: build_graph(["cat", "cot", "dog", "dig"]))
    solution = {"path": ["cat", "dog", "dig"], "shortest_count": 1}
    progress = {"path": ["cat", "cot"]}
    reveal = WordLadder().reveal(solution, progress)
    assert reveal == {**solution, "from_last": {"word": "cot", "path": None}}
    # A last word missing from the graph (shouldn't happen) is a dead end too.
    missing = WordLadder().reveal(solution, {"path": ["cat", "zzz"]})
    assert missing["from_last"] == {"word": "zzz", "path": None}


def test_reveal_after_solve_has_no_from_last():
    game, gen, progress = make(level=5, seed=3)
    solved = play(game, gen, progress, *({"word": w} for w in gen.solution["path"][1:])).progress
    assert "from_last" not in game.reveal(gen.solution, solved)


def test_is_fast_solve_steps_par_plus_one():
    game = GAMES["word_ladder"]
    assert game.is_fast_solve(59_999, {"steps": 4, "par": 3}) is True
    assert game.is_fast_solve(59_999, {"steps": 5, "par": 3}) is False
    assert game.is_fast_solve(60_000, {"steps": 3, "par": 3}) is False
