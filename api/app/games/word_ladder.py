"""Word ladder: change one letter at a time to turn the start word into the target."""

import random
from collections import deque
from collections.abc import Callable, Iterable
from functools import cache

from app.games.base import GameId, Generated, MoveResult
from app.games.word_guess import is_inflected
from app.words import DATA, is_allowed
from app.words import words as tier_words

# level: (length, path_length, max_tier)
LEVELS: dict[int, tuple[int, int, int]] = {
    1: (3, 3, 1), 2: (3, 4, 1), 3: (4, 3, 1), 4: (4, 4, 1), 5: (4, 5, 1),
    6: (4, 5, 2), 7: (5, 4, 1), 8: (5, 5, 1), 9: (5, 6, 2), 10: (5, 7, 2),
}
ATTEMPTS = 50  # random starts tried before settling for the closest distance seen


def build_graph(words: Iterable[str]) -> dict[str, list[str]]:
    """Words one letter apart are neighbours. Wildcard buckets: "c_ld" -> ["cold", "cord"]."""
    unique = sorted(set(words))
    buckets: dict[str, list[str]] = {}
    for w in unique:
        for i in range(len(w)):
            buckets.setdefault(f"{w[:i]}_{w[i + 1:]}", []).append(w)
    graph: dict[str, set[str]] = {w: set() for w in unique}
    for bucket in buckets.values():
        for w in bucket:
            graph[w].update(bucket)
    return {w: sorted(n - {w}) for w, n in graph.items()}


def bfs_distances(graph: dict[str, list[str]], start: str) -> dict[str, int]:
    """Steps from `start` to every word reachable from it."""
    dist = {start: 0}
    queue = deque([start])
    while queue:
        word = queue.popleft()
        for n in graph[word]:
            if n not in dist:
                dist[n] = dist[word] + 1
                queue.append(n)
    return dist


def shortest_path(graph: dict[str, list[str]], start: str, target: str,
                  rank: Callable[[str], int]) -> list[str]:
    """One shortest path start..target, taking the lowest-ranked word at each step (ties: alphabetical)."""
    to_target = bfs_distances(graph, target)
    if start not in to_target:
        raise ValueError(f"no path from {start} to {target}")
    path = [start]
    while path[-1] != target:
        d = to_target[path[-1]]
        path.append(min((n for n in graph[path[-1]] if to_target.get(n) == d - 1),
                        key=lambda n: (rank(n), n)))
    return path


@cache
def full_graph(length: int) -> dict[str, list[str]]:
    """Graph of every allowed word of `length` (plus tier words), so par is the true minimum."""
    allowed = (DATA / "allowed.txt").read_text(encoding="utf-8").split()
    return build_graph([w for w in allowed if len(w) == length] + tier_words(length, 3))


@cache
def _ranks(length: int) -> dict[str, int]:
    """0 for tier 1, 1 for tier 2, 2 for tier 3; words missing here are allowed-only."""
    ranks: dict[str, int] = {}
    for tier in (3, 2, 1):
        ranks.update((w, tier - 1) for w in tier_words(length, tier))
    return ranks


def _rank(word: str) -> int:
    return _ranks(len(word)).get(word, 3)


@cache
def _pool(length: int, max_tier: int) -> tuple[str, ...]:
    """Possible start and target words: the tier words minus plural and -ed forms."""
    return tuple(w for w in tier_words(length, max_tier) if not is_inflected(w))


def _pick_pair(level: int, rng: random.Random, exclude: set[str]) -> tuple[str, str, int]:
    """(start, target, par). Prefers a fresh pair at exactly the level's path length."""
    length, path_length, max_tier = LEVELS[level]
    graph, pool = full_graph(length), _pool(length, max_tier)
    reuse: tuple[str, str, int] | None = None  # an exact pair that is excluded
    # Fallback: fresh pairs first, then distance closest to path_length, then the shorter one;
    # strict "<" keeps the earliest seen on a full tie.
    closest: tuple[tuple[bool, int, int], str, str] | None = None  # (key, start, target)
    for _ in range(ATTEMPTS):
        start = rng.choice(pool)
        dist = bfs_distances(graph, start)
        exact = [t for t in pool if dist.get(t) == path_length]
        fresh = [t for t in exact if f"{start}-{t}" not in exclude]
        if fresh:
            return start, rng.choice(fresh), path_length
        if exact and reuse is None:
            reuse = start, rng.choice(exact), path_length
        for t in pool:
            if dist.get(t, 0) >= 1:
                key = (f"{start}-{t}" in exclude, abs(dist[t] - path_length), dist[t])
                if closest is None or key < closest[0]:
                    closest = key, start, t
    if reuse:
        return reuse
    if closest is None:
        raise RuntimeError(f"no word ladder found for level {level}")
    (_, _, par), start, target = closest
    return start, target, par


class WordLadder:
    id: GameId = "word_ladder"
    name = "Word ladder"
    description = "Change one letter at a time to turn the start word into the target."

    def generate(self, level: int, rng: random.Random, exclude: set[str]) -> Generated:
        if level not in LEVELS:
            raise ValueError(f"level must be 1..10, got {level}")
        start, target, par = _pick_pair(level, rng, exclude)
        path = shortest_path(full_graph(len(start)), start, target, _rank)
        return Generated(
            public={"start": start, "target": target, "length": len(start), "par": par},
            solution={"path": path},
            answer_key=f"{start}-{target}",
        )

    def initial_progress(self, public: dict) -> dict:
        return {"path": [public["start"]], "undo_used": False}

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        path = progress["path"]
        undo = move.get("undo") is True
        if undo:
            error = self._check_undo(public, progress)
            new_path = path[:-1]
        else:
            raw = move.get("word")
            # A missing or non-string word becomes "" so it fails the "Letters only" check.
            word = raw.strip().lower() if isinstance(raw, str) else ""
            error = self._check_word(public, path, word)
            new_path = [*path, word]
        if error:
            return MoveResult(progress=progress, feedback={}, solved=False, failed=False,
                              mistake=False, error=error)
        return MoveResult(
            progress={"path": new_path, "undo_used": progress["undo_used"] or undo},
            feedback={},
            solved=new_path[-1] == public["target"],
            failed=False,  # no fail state: you can only give up
            mistake=False,  # rejected words are never counted
        )

    def _check_undo(self, public: dict, progress: dict) -> str | None:
        if progress["path"][-1] == public["target"]:
            return "Game over"
        if progress["undo_used"]:
            return "You already used your undo"
        if len(progress["path"]) < 2:
            return "Nothing to undo"
        return None

    def _check_word(self, public: dict, path: list[str], word: str) -> str | None:
        if path[-1] == public["target"]:
            return "Game over"
        if not word.isascii() or not word.isalpha():
            return "Letters only"
        if len(word) != public["length"]:
            return f"Use {public['length']} letters"
        if not is_allowed(word):
            return "Not in word list"
        if sum(a != b for a, b in zip(word, path[-1])) != 1:
            return "You can only change one letter at a time"
        return None

    def solve_stats(self, public: dict, progress: dict) -> dict:
        return {"steps": len(progress["path"]) - 1, "par": public["par"]}

    def reveal(self, solution: dict) -> dict:
        return {"path": solution["path"]}
