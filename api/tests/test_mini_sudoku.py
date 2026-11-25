import random
import time

import pytest

from app.games import GAMES
from app.games.mini_sudoku import (
    LEVELS,
    RIGHT_ALL_ALONG,
    MiniSudoku,
    box_shape,
    count_solutions,
    full_grid,
    make_puzzle,
)

# A hand-made, uniquely solvable 4x4 puzzle so move tests are deterministic.
# Givens: (0,0)=1, (0,3)=4, (1,1)=4, (2,2)=4, (2,3)=3, (3,0)=4, (3,3)=1.
SOLUTION = [[1, 2, 3, 4], [3, 4, 1, 2], [2, 1, 4, 3], [4, 3, 2, 1]]
PUZZLE = [[1, 0, 0, 4], [0, 4, 0, 0], [0, 0, 4, 3], [4, 0, 0, 1]]


def hand_made():
    game = MiniSudoku()
    public = {"size": 4, "box_rows": 2, "box_cols": 2, "grid": [row[:] for row in PUZZLE]}
    solution = {"grid": [row[:] for row in SOLUTION]}
    return game, public, solution, game.initial_progress(public)


def play(game, public, solution, progress, *moves):
    """Apply (row, col, value) moves in order; return the last result."""
    result = None
    for row, col, value in moves:
        result = game.apply_move(public, solution, progress, {"row": row, "col": col, "value": value})
        assert result.error is None, result.error
        progress = result.progress
    return result


def solve_moves(public, solution):
    size = public["size"]
    return [(r, c, solution["grid"][r][c]) for r in range(size) for c in range(size) if public["grid"][r][c] == 0]


def is_valid_full(grid, size):
    br, bc = box_shape(size)
    want = set(range(1, size + 1))
    rows = [set(row) for row in grid]
    cols = [{grid[r][c] for r in range(size)} for c in range(size)]
    boxes = [{grid[r][c] for r in range(r0, r0 + br) for c in range(c0, c0 + bc)}
             for r0 in range(0, size, br) for c0 in range(0, size, bc)]
    return all(len(row) == size for row in grid) and all(group == want for group in rows + cols + boxes)


def all_4x4_keys():
    keys: list[str] = []

    def fill(cells: list[int]):
        if len(cells) == 16:
            keys.append("".join(map(str, cells)))
            return
        r, c = divmod(len(cells), 4)
        for v in range(1, 5):
            clash = any(
                cells[i] == v for i in range(len(cells))
                if i // 4 == r or i % 4 == c or (i // 4 // 2, i % 4 // 2) == (r // 2, c // 2)
            )
            if not clash:
                fill([*cells, v])

    fill([])
    return keys


def test_registered():
    game = GAMES["mini_sudoku"]
    assert isinstance(game, MiniSudoku)
    assert game.id == "mini_sudoku"
    assert game.name == "Mini sudoku"
    assert game.description == "Fill the grid so every row, column and box has each number once."


def test_box_shape():
    assert box_shape(4) == (2, 2)
    assert box_shape(6) == (2, 3)


def test_full_grid_valid():
    for size in (4, 6):
        for seed in range(5):
            assert is_valid_full(full_grid(size, random.Random(seed)), size)


def test_count_solutions():
    assert count_solutions([[0] * 4 for _ in range(4)], 4) == 2  # stops at the default limit
    assert count_solutions([[0] * 4 for _ in range(4)], 4, limit=1000) == 288
    assert count_solutions([row[:] for row in SOLUTION], 4) == 1
    assert count_solutions([row[:] for row in PUZZLE], 4) == 1  # the hand-made fixture stays unique
    assert count_solutions([[1, 1, 0, 0]] + [[0] * 4 for _ in range(3)], 4) == 0  # givens clash


def test_puzzle_unique():
    for level, (size, givens) in LEVELS.items():
        for seed in range(3):
            start = time.perf_counter()
            puzzle, solution = make_puzzle(size, givens, random.Random(seed))
            elapsed = time.perf_counter() - start
            assert elapsed < 2, f"level {level} seed {seed}: {elapsed:.2f}s"
            assert is_valid_full(solution, size)
            assert count_solutions(puzzle, size) == 1, f"level {level} seed {seed}"
            assert all(puzzle[r][c] in (0, solution[r][c]) for r in range(size) for c in range(size))
            have = sum(v != 0 for row in puzzle for v in row)
            assert have <= givens + 2, f"level {level} seed {seed}: {have} givens, target {givens}"
            if level <= 7:
                assert have == givens, f"level {level} seed {seed}: {have} givens, target {givens}"


def test_generate_shapes():
    game = MiniSudoku()
    for level, (size, givens) in LEVELS.items():
        gen = game.generate(level, random.Random(level), set())
        br, bc = box_shape(size)
        assert set(gen.public) == {"size", "box_rows", "box_cols", "grid"}
        assert (gen.public["size"], gen.public["box_rows"], gen.public["box_cols"]) == (size, br, bc)
        assert set(gen.solution) == {"grid"}
        assert gen.answer_key == "".join(str(v) for row in gen.solution["grid"] for v in row)
        assert count_solutions(gen.public["grid"], size) == 1
        empty = sum(v == 0 for row in gen.public["grid"] for v in row)
        assert empty > 0  # the answer is not in public


def test_generate_rejects_bad_level():
    for level in (0, 11):
        with pytest.raises(ValueError):
            MiniSudoku().generate(level, random.Random(1), set())


def test_grids_not_shared():
    game = MiniSudoku()
    gen = game.generate(1, random.Random(1), set())
    progress = game.initial_progress(gen.public)
    assert progress == {"entries": gen.public["grid"], "mistakes": 0, "conflicts": [], "hinted": []}
    grids = [gen.public["grid"], gen.solution["grid"], progress["entries"]]
    rows = [id(row) for grid in grids for row in grid]
    assert len({id(g) for g in grids}) == 3
    assert len(set(rows)) == len(rows)


def test_exclude_avoids_keys():
    game = MiniSudoku()
    first = game.generate(1, random.Random(7), set()).answer_key
    second = game.generate(1, random.Random(7), {first}).answer_key
    assert second != first


def test_exclude_everything_still_generates():
    keys = all_4x4_keys()
    assert len(keys) == 288
    gen = MiniSudoku().generate(1, random.Random(3), set(keys))
    assert gen.answer_key in keys


def test_conflict_counts_mistake():
    game, public, solution, progress = hand_made()
    result = play(game, public, solution, progress, (0, 1, 1))  # 1 is already in row 0
    assert result.mistake is True
    assert [0, 1] in result.progress["conflicts"]
    assert result.progress["mistakes"] == 1
    assert result.progress["entries"][0][1] == 1  # kept so it can be highlighted
    assert result.solved is False and result.failed is False


def test_both_clashing_cells_listed_including_given():
    game, public, solution, progress = hand_made()
    result = play(game, public, solution, progress, (0, 1, 1))
    assert result.progress["conflicts"] == [[0, 0], [0, 1]]
    assert result.feedback == {"conflicts": [[0, 0], [0, 1]]}


def test_feedback_not_linked_to_progress():
    game, public, solution, progress = hand_made()
    result = play(game, public, solution, progress, (0, 1, 1))
    assert result.feedback["conflicts"] is not result.progress["conflicts"]
    assert all(f is not p for f, p in zip(result.feedback["conflicts"], result.progress["conflicts"]))


def test_wrong_but_not_clashing_is_not_a_mistake_and_fixing_clears_both():
    game, public, solution, progress = hand_made()
    first = play(game, public, solution, progress, (1, 0, 2))  # wrong (answer is 3) but no clash
    assert first.mistake is False and first.progress["conflicts"] == [] and first.progress["mistakes"] == 0
    clash = play(game, public, solution, first.progress, (1, 2, 2))
    assert clash.mistake is True
    assert clash.progress["conflicts"] == [[1, 0], [1, 2]]
    fixed = play(game, public, solution, clash.progress, (1, 2, 1))
    assert fixed.mistake is False
    assert fixed.progress["conflicts"] == []
    assert fixed.progress["mistakes"] == 1


def test_clearing_clears_conflicts_and_is_not_a_mistake():
    game, public, solution, progress = hand_made()
    clash = play(game, public, solution, progress, (0, 1, 1))
    cleared = play(game, public, solution, clash.progress, (0, 1, 0))
    assert cleared.mistake is False
    assert cleared.progress["conflicts"] == []
    assert cleared.progress["entries"][0][1] == 0
    assert cleared.progress["mistakes"] == 1


def test_same_value_again_is_no_change():
    game, public, solution, progress = hand_made()
    clash = play(game, public, solution, progress, (0, 1, 1))
    again = play(game, public, solution, clash.progress, (0, 1, 1))
    assert again.mistake is False
    assert again.progress == clash.progress
    assert again.progress["mistakes"] == 1
    empty = play(game, public, solution, progress, (0, 1, 0))  # clearing an empty cell
    assert empty.mistake is False and empty.progress == progress


def test_different_clashing_value_is_another_mistake():
    game, public, solution, progress = hand_made()
    result = play(game, public, solution, progress, (0, 1, 1), (0, 1, 4))  # 4 clashes with (1,1) and (0,3)
    assert result.mistake is True
    assert result.progress["mistakes"] == 2
    assert result.progress["conflicts"] == [[0, 1], [0, 3], [1, 1]]


def test_no_fail_state():
    game, public, solution, progress = hand_made()
    for i in range(10):
        result = play(game, public, solution, progress, (0, 1, 1 if i % 2 == 0 else 4))
        assert result.mistake is True and result.failed is False
        progress = result.progress
    assert progress["mistakes"] == 10


def test_move_does_not_mutate_input():
    game, public, solution, progress = hand_made()
    before = {"entries": [row[:] for row in progress["entries"]], "mistakes": 0, "conflicts": [], "hinted": []}
    play(game, public, solution, progress, (0, 1, 1))
    assert progress == before
    assert public["grid"] == PUZZLE and solution["grid"] == SOLUTION


def test_edit_given_rejected():
    game, public, solution, progress = hand_made()
    result = game.apply_move(public, solution, progress, {"row": 0, "col": 0, "value": 2})
    assert result.error == "That number is fixed"
    assert result.progress == progress
    assert result.mistake is False and result.solved is False and result.failed is False
    assert result.feedback == {}


def test_error_strings():
    game, public, solution, progress = hand_made()

    def err(move):
        result = game.apply_move(public, solution, progress, move)
        assert result.progress == progress and result.mistake is False
        assert result.solved is False and result.failed is False
        return result.error

    for bad in (-1, 4, True, "0", 1.0, None):
        assert err({"row": bad, "col": 1, "value": 2}) == "Not a cell", bad
        assert err({"row": 1, "col": bad, "value": 2}) == "Not a cell", bad
    assert err({"col": 1, "value": 2}) == "Not a cell"
    for bad in (-1, 5, True, "2", 2.0, None):
        assert err({"row": 0, "col": 1, "value": bad}) == "Use 1 to 4", bad
    assert err({"row": 0, "col": 1}) == "Use 1 to 4"
    assert err({"row": 9, "col": 0, "value": 9}) == "Not a cell"   # cell before value
    assert err({"row": 0, "col": 0, "value": 5}) == "Use 1 to 4"   # value before given
    assert err({"row": 0, "col": 0, "value": 1}) == "That number is fixed"


def test_six_by_six_value_error():
    game = MiniSudoku()
    gen = game.generate(4, random.Random(2), set())
    progress = game.initial_progress(gen.public)
    result = game.apply_move(gen.public, gen.solution, progress, {"row": 0, "col": 0, "value": 7})
    assert result.error == "Use 1 to 6"


def test_solve():
    game = MiniSudoku()
    for level in (1, 4):
        gen = game.generate(level, random.Random(5), set())
        progress = game.initial_progress(gen.public)
        moves = solve_moves(gen.public, gen.solution)
        for i, (r, c, v) in enumerate(moves):
            result = game.apply_move(gen.public, gen.solution, progress, {"row": r, "col": c, "value": v})
            assert result.error is None and result.mistake is False and result.failed is False
            assert result.solved is (i == len(moves) - 1)
            progress = result.progress
        assert progress["entries"] == gen.solution["grid"]
        assert progress["entries"] is not gen.solution["grid"]
        assert game.solve_stats(gen.public, progress) == {"size": gen.public["size"], "mistakes": 0}
        reveal = game.reveal(gen.solution, game.initial_progress(gen.public))
        assert reveal == {"grid": gen.solution["grid"]}


def test_solve_after_mistakes_counts_them():
    game, public, solution, progress = hand_made()
    result = play(game, public, solution, progress, (0, 1, 1), *solve_moves(public, solution))
    assert result.solved is True
    assert game.solve_stats(public, result.progress) == {"size": 4, "mistakes": 1}


def test_move_after_solved_is_game_over():
    game, public, solution, progress = hand_made()
    done = play(game, public, solution, progress, *solve_moves(public, solution)).progress
    for move in ({"row": 0, "col": 0, "value": 2}, {"row": 0, "col": 1, "value": 3}, {"row": 9, "col": 9, "value": 9}):
        result = game.apply_move(public, solution, done, move)
        assert result.error == "Game over"
        assert result.progress == done
        assert result.mistake is False and result.solved is False and result.failed is False


def test_full_grid_with_conflicts_not_solved():
    game, public, solution, progress = hand_made()
    moves = solve_moves(public, solution)
    *rest, (r, c, v) = moves
    wrong = 1 if v != 1 else 2
    result = play(game, public, solution, progress, *rest, (r, c, wrong))
    assert all(all(row) for row in result.progress["entries"])
    assert result.solved is False
    assert result.progress["conflicts"]


def hint(game, public, solution, progress, row, col):
    return game.use_life(public, solution, progress, {"row": row, "col": col})


def assert_rejected(result, progress, error):
    assert result.error == error
    assert result.progress == progress
    assert result.feedback == {}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)


def test_hint_fills_an_empty_cell_with_the_answer():
    game, public, solution, progress = hand_made()
    assert game.life_kind == "hint"
    result = hint(game, public, solution, progress, 0, 1)
    assert result.error is None
    assert result.progress["entries"][0][1] == 2
    assert result.progress["hinted"] == [[0, 1]]
    assert result.progress["mistakes"] == 0 and result.progress["conflicts"] == []
    assert result.feedback == {"conflicts": []}
    assert (result.solved, result.failed, result.mistake) == (False, False, False)
    assert progress["entries"][0][1] == 0 and progress["hinted"] == []  # input not mutated
    assert game.awaiting_life(result.progress) is False


def test_hint_fixes_a_wrong_cell_and_recomputes_conflicts():
    game, public, solution, progress = hand_made()
    wrong = play(game, public, solution, progress, (0, 1, 1)).progress  # clashes with the given 1
    assert wrong["conflicts"] and wrong["mistakes"] == 1
    result = hint(game, public, solution, wrong, 0, 1)
    assert result.error is None
    assert result.progress["entries"][0][1] == 2
    assert result.progress["conflicts"] == []
    assert result.progress["mistakes"] == 1  # a hint is not a mistake and erases none
    assert result.mistake is False


def test_hinted_cell_is_fixed_like_a_given():
    game, public, solution, progress = hand_made()
    hinted = hint(game, public, solution, progress, 0, 1).progress
    for value in (3, 0):
        result = game.apply_move(public, solution, hinted, {"row": 0, "col": 1, "value": value})
        assert_rejected(result, hinted, "That number is fixed")
    assert_rejected(hint(game, public, solution, hinted, 0, 1), hinted, "That number is fixed")
    two = hint(game, public, solution, hinted, 1, 0).progress  # several hints on one card
    assert two["hinted"] == [[0, 1], [1, 0]]


def test_hint_errors():
    game, public, solution, progress = hand_made()
    for bad in (-1, 4, True, "0", 1.0, None):
        assert_rejected(hint(game, public, solution, progress, bad, 1), progress, "Not a cell")
        assert_rejected(hint(game, public, solution, progress, 1, bad), progress, "Not a cell")
    assert_rejected(game.use_life(public, solution, progress, {}), progress, "Not a cell")
    assert_rejected(game.use_life(public, solution, progress, {"row": 0}), progress, "Not a cell")
    assert_rejected(hint(game, public, solution, progress, 0, 0), progress, "That number is fixed")  # a given


def test_hint_on_a_cell_already_right_still_works_and_says_so():
    game, public, solution, progress = hand_made()
    right = play(game, public, solution, progress, (0, 1, 2)).progress
    result = hint(game, public, solution, right, 0, 1)
    assert result.error is None
    assert result.progress["entries"][0][1] == 2
    assert result.progress["hinted"] == [[0, 1]]
    assert result.feedback == {"conflicts": [], "note": RIGHT_ALL_ALONG}
    assert RIGHT_ALL_ALONG == "Your instincts were right on that one."
    assert result.mistake is False


def test_hint_on_an_empty_or_wrong_cell_has_no_note():
    game, public, solution, progress = hand_made()
    assert "note" not in hint(game, public, solution, progress, 0, 1).feedback
    wrong = play(game, public, solution, progress, (0, 1, 3)).progress
    assert "note" not in hint(game, public, solution, wrong, 0, 1).feedback


def test_hint_can_solve_and_then_game_over():
    game, public, solution, progress = hand_made()
    *rest, (r, c, _) = solve_moves(public, solution)
    almost = play(game, public, solution, progress, *rest).progress
    result = hint(game, public, solution, almost, r, c)
    assert result.error is None and result.solved is True
    assert_rejected(hint(game, public, solution, result.progress, 0, 1), result.progress, "Game over")


def test_old_progress_without_hinted_still_plays():
    game, public, solution, progress = hand_made()
    old = {k: v for k, v in progress.items() if k != "hinted"}  # a card from before lives
    assert play(game, public, solution, old, (0, 1, 2)).progress["entries"][0][1] == 2
    assert hint(game, public, solution, old, 1, 0).progress["hinted"] == [[1, 0]]


def test_is_fast_solve_by_size():
    game = MiniSudoku()
    assert game.is_fast_solve(46_000, {"size": 4, "mistakes": 0}) is False
    assert game.is_fast_solve(44_999, {"size": 4, "mistakes": 1}) is True
    assert game.is_fast_solve(44_999, {"size": 4, "mistakes": 2}) is False
    assert game.is_fast_solve(149_000, {"size": 6, "mistakes": 1}) is True
    assert game.is_fast_solve(150_000, {"size": 6, "mistakes": 0}) is False
