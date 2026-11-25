"""Mini sudoku: fill a 4x4 or 6x6 grid so every row, column and box holds each number once."""

import random

from app.games.base import GameId, Generated, MoveResult

# level: (size, givens)
LEVELS: dict[int, tuple[int, int]] = {
    1: (4, 10), 2: (4, 8), 3: (4, 6), 4: (6, 24), 5: (6, 21),
    6: (6, 18), 7: (6, 16), 8: (6, 14), 9: (6, 12), 10: (6, 10),
}
GRID_ATTEMPTS = 20  # fresh grids dug per puzzle before keeping the one with the fewest givens
KEY_ATTEMPTS = 5  # puzzles tried to dodge excluded answer keys before accepting a repeat
FAST_MS_4X4 = 45_000  # a fast 4x4 solve is under 45 s
FAST_MS_LARGER = 150_000  # a fast 6x6 solve is under 2.5 min
FAST_MAX_MISTAKES = 1
BOX_SHAPES: dict[int, tuple[int, int]] = {4: (2, 2), 6: (2, 3)}  # size: (box rows, box cols)
RIGHT_ALL_ALONG = "Your instincts were right on that one."  # a hint's note when the cell already held the answer

Grid = list[list[int]]


def box_shape(size: int) -> tuple[int, int]:
    """(rows, cols) of one box: 4 -> (2, 2), 6 -> (2, 3)."""
    if size not in BOX_SHAPES:
        raise ValueError(f"size must be 4 or 6, got {size}")
    return BOX_SHAPES[size]


def _box(r: int, c: int, size: int) -> int:
    br, bc = BOX_SHAPES[size]
    return (r // br) * (size // bc) + c // bc


def full_grid(size: int, rng: random.Random) -> Grid:
    """A random complete valid grid, by backtracking with shuffled digits."""
    grid = [[0] * size for _ in range(size)]
    rows, cols, boxes = [0] * size, [0] * size, [0] * size

    def fill(i: int) -> bool:
        if i == size * size:
            return True
        r, c = divmod(i, size)
        b = _box(r, c, size)
        digits = list(range(1, size + 1))
        rng.shuffle(digits)
        for v in digits:
            bit = 1 << v
            if (rows[r] | cols[c] | boxes[b]) & bit:
                continue
            grid[r][c] = v
            rows[r] |= bit
            cols[c] |= bit
            boxes[b] |= bit
            if fill(i + 1):
                return True
            rows[r] ^= bit
            cols[c] ^= bit
            boxes[b] ^= bit
        grid[r][c] = 0
        return False

    fill(0)
    return grid


def count_solutions(grid: Grid, size: int, limit: int = 2) -> int:
    """Solutions of `grid` (0 = empty), counting no further than `limit`. Clashing givens -> 0."""
    all_digits = (1 << (size + 1)) - 2  # bits 1..size
    rows, cols, boxes = [0] * size, [0] * size, [0] * size
    empty: list[tuple[int, int, int]] = []
    for r in range(size):
        for c in range(size):
            b, v = _box(r, c, size), grid[r][c]
            if not v:
                empty.append((r, c, b))
                continue
            bit = 1 << v
            if (rows[r] | cols[c] | boxes[b]) & bit:
                return 0
            rows[r] |= bit
            cols[c] |= bit
            boxes[b] |= bit
    count = 0

    def search() -> None:
        nonlocal count
        if not empty:
            count += 1
            return
        # Fill the cell with the fewest candidates first.
        best, best_free = 0, -1
        for i, (r, c, b) in enumerate(empty):
            free = all_digits & ~(rows[r] | cols[c] | boxes[b])
            if best_free < 0 or free.bit_count() < best_free.bit_count():
                best, best_free = i, free
                if free.bit_count() <= 1:
                    break
        r, c, b = empty.pop(best)
        while best_free and count < limit:
            bit = best_free & -best_free
            best_free ^= bit
            rows[r] |= bit
            cols[c] |= bit
            boxes[b] |= bit
            search()
            rows[r] ^= bit
            cols[c] ^= bit
            boxes[b] ^= bit
        empty.insert(best, (r, c, b))

    search()
    return min(count, limit)


def _dig(solution: Grid, size: int, givens: int, rng: random.Random) -> Grid:
    """Empty cells in random order, putting one back if removing it allows a second solution."""
    puzzle = [row[:] for row in solution]
    cells = [(r, c) for r in range(size) for c in range(size)]
    rng.shuffle(cells)
    have = size * size
    for r, c in cells:
        if have <= givens:
            break
        puzzle[r][c] = 0
        if count_solutions(puzzle, size) == 1:
            have -= 1
        else:
            puzzle[r][c] = solution[r][c]
    return puzzle


def _answer_key(solution: Grid) -> str:
    return "".join(str(v) for row in solution for v in row)


def _givens(grid: Grid) -> int:
    return sum(v != 0 for row in grid for v in row)


def make_puzzle(size: int, givens: int, rng: random.Random) -> tuple[Grid, Grid]:
    """(puzzle, solution) with one solution and `givens` filled cells, or the fewest reached in
    GRID_ATTEMPTS fresh grids (so generation never hangs)."""
    best: tuple[Grid, Grid] | None = None
    for _ in range(GRID_ATTEMPTS):
        solution = full_grid(size, rng)
        puzzle = _dig(solution, size, givens, rng)
        if best is None or _givens(puzzle) < _givens(best[0]):
            best = (puzzle, solution)
        if _givens(puzzle) <= givens:
            break
    assert best is not None
    return best


def find_conflicts(entries: Grid, size: int) -> list[list[int]]:
    """Every filled cell whose value is also in another cell of its row, column or box, sorted."""
    groups: dict[tuple[str, int, int], list[tuple[int, int]]] = {}
    for r in range(size):
        for c in range(size):
            v = entries[r][c]
            if v:
                for unit in (("row", r, v), ("col", c, v), ("box", _box(r, c, size), v)):
                    groups.setdefault(unit, []).append((r, c))
    clashing = {cell for cells in groups.values() if len(cells) > 1 for cell in cells}
    return [[r, c] for r, c in sorted(clashing)]


def _is_solved(progress: dict) -> bool:
    return all(all(row) for row in progress["entries"]) and not progress["conflicts"]


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_cell(row: object, col: object, size: int) -> bool:
    return _is_int(row) and _is_int(col) and 0 <= row < size and 0 <= col < size


def _is_fixed(public: dict, progress: dict, row: int, col: int) -> bool:
    """Givens and hinted cells can't change."""
    return bool(public["grid"][row][col]) or [row, col] in progress.get("hinted", [])


def _placed(public: dict, progress: dict, entries: Grid, judged: tuple[int, int] | None) -> MoveResult:
    """The result of a changed grid: conflicts recomputed, other progress keys kept (e.g. "lives_used").

    `judged` is the cell the player just filled: a mistake if it clashes now. None for a clear or a hint.
    """
    conflicts = find_conflicts(entries, public["size"])
    mistake = judged is not None and list(judged) in conflicts
    new = {**progress, "entries": entries, "mistakes": progress["mistakes"] + mistake, "conflicts": conflicts}
    return MoveResult(
        progress=new,
        feedback={"conflicts": [p[:] for p in conflicts]},
        solved=_is_solved(new),
        failed=False,  # no fail state: mistakes never end the game
        mistake=mistake,
    )


class MiniSudoku:
    id: GameId = "mini_sudoku"
    name = "Mini sudoku"
    description = "Fill the grid so every row, column and box has each number once."
    life_kind = "hint"

    def generate(self, level: int, rng: random.Random, exclude: set[str]) -> Generated:
        if level not in LEVELS:
            raise ValueError(f"level must be 1..10, got {level}")
        size, givens = LEVELS[level]
        puzzle, solution = make_puzzle(size, givens, rng)
        for _ in range(KEY_ATTEMPTS - 1):  # dodge excluded keys, then accept a repeat rather than fail
            if _answer_key(solution) not in exclude:
                break
            puzzle, solution = make_puzzle(size, givens, rng)
        box_rows, box_cols = box_shape(size)
        return Generated(
            public={"size": size, "box_rows": box_rows, "box_cols": box_cols, "grid": puzzle},
            solution={"grid": solution},
            answer_key=_answer_key(solution),
        )

    def initial_progress(self, public: dict) -> dict:
        return {"entries": [row[:] for row in public["grid"]], "mistakes": 0, "conflicts": [], "hinted": []}

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        error = self._check(public, progress, move)
        if error:
            return MoveResult(progress=progress, feedback={}, solved=False, failed=False,
                              mistake=False, error=error)
        row, col, value = move["row"], move["col"], move["value"]
        if progress["entries"][row][col] == value:  # nothing changes, so nothing counts
            return MoveResult(progress=progress, feedback={"conflicts": [p[:] for p in progress["conflicts"]]},
                              solved=False, failed=False, mistake=False)
        entries = [r[:] for r in progress["entries"]]
        entries[row][col] = value
        return _placed(public, progress, entries, judged=(row, col) if value else None)

    def use_life(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        """A hint: the answer goes into the chosen cell, which is then fixed like a given. Never a mistake.

        Any changeable cell takes a hint, even one already right: it still costs the life, and the feedback
        carries a note saying the player had it right.
        """
        error = self._check_hint(public, progress, move)
        if error:
            return MoveResult(progress=progress, feedback={}, solved=False, failed=False,
                              mistake=False, error=error)
        row, col = move["row"], move["col"]
        answer = solution["grid"][row][col]
        was_right = progress["entries"][row][col] == answer
        entries = [r[:] for r in progress["entries"]]
        entries[row][col] = answer
        hinted = [*progress.get("hinted", []), [row, col]]  # old progress has no "hinted"
        result = _placed(public, {**progress, "hinted": hinted}, entries, judged=None)
        if was_right:
            result.feedback = {**result.feedback, "note": RIGHT_ALL_ALONG}
        return result

    def awaiting_life(self, progress: dict) -> bool:
        return False  # never paused: there is no fail state to hold

    def _check(self, public: dict, progress: dict, move: dict) -> str | None:
        size = public["size"]
        if _is_solved(progress):
            return "Game over"
        row, col, value = move.get("row"), move.get("col"), move.get("value")
        if not _is_cell(row, col, size):
            return "Not a cell"
        if not (_is_int(value) and 0 <= value <= size):
            return f"Use 1 to {size}"
        if _is_fixed(public, progress, row, col):
            return "That number is fixed"
        return None

    def _check_hint(self, public: dict, progress: dict, move: dict) -> str | None:
        if _is_solved(progress):
            return "Game over"
        row, col = move.get("row"), move.get("col")
        if not _is_cell(row, col, public["size"]):
            return "Not a cell"
        if _is_fixed(public, progress, row, col):
            return "That number is fixed"
        return None

    def solve_stats(self, public: dict, progress: dict) -> dict:
        return {"size": public["size"], "mistakes": progress["mistakes"]}

    def is_fast_solve(self, elapsed_ms: int, stats: dict) -> bool:
        limit = FAST_MS_4X4 if stats["size"] == 4 else FAST_MS_LARGER
        return elapsed_ms < limit and stats["mistakes"] <= FAST_MAX_MISTAKES

    def reveal(self, solution: dict, progress: dict) -> dict:
        return {"grid": [row[:] for row in solution["grid"]]}
