"""Word ladder: change one letter at a time to turn the start word into the target."""

import random
from collections import deque
from collections.abc import Callable, Iterable
from functools import cache

from app.games.base import GameId, Generated, MoveResult
from app.words import allowed_words, is_allowed, is_inflected
from app.words import words as tier_words

# level: (length, path_length, max_tier). Start and target differ in every letter, so path_length >= length.
LEVELS: dict[int, tuple[int, int, int]] = {
    1: (3, 3, 1), 2: (3, 4, 1), 3: (4, 4, 1), 4: (4, 5, 1), 5: (4, 5, 2),
    6: (4, 6, 2), 7: (5, 5, 1), 8: (5, 6, 1), 9: (5, 6, 2), 10: (5, 7, 2),
}
ATTEMPTS = 100  # random starts tried before settling for the closest distance seen
MAX_PATH = 40  # a word move on a path this long is refused (a life's undo still works)
FAST_MS = 60_000  # a fast solve is under a minute
FAST_EXTRA_STEPS = 1  # and at most this many steps over par (invalid words don't count)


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


def count_shortest_paths(graph: dict[str, list[str]], start: str, target: str) -> int:
    """Number of distinct shortest paths start..target (0 if unreachable), by BFS layer counting."""
    dist, count = {start: 0}, {start: 1}
    queue = deque([start])
    while queue:
        word = queue.popleft()
        if word == target:
            break  # every path into target came from the previous layer, already counted
        for n in graph[word]:
            if n not in dist:
                dist[n], count[n] = dist[word] + 1, 0
                queue.append(n)
            if dist[n] == dist[word] + 1:
                count[n] += count[word]
    return count.get(target, 0)


@cache
def common_graph(length: int, max_tier: int) -> dict[str, list[str]]:
    """Graph of the level's tier words. Start, target, par and the solution path come from it,
    so par is always reachable with everyday words; moves may use any allowed word."""
    return build_graph(tier_words(length, max_tier))


@cache
def full_graph(length: int) -> dict[str, list[str]]:
    """Graph of every allowed word of `length` (plus the common words): the words a move may use."""
    return build_graph([*allowed_words(length), *tier_words(length, 3)])


def _key(start: str, target: str) -> str:
    """answer_key for a pair, the same either way round."""
    return "-".join(sorted([start, target]))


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


def all_different(a: str, b: str) -> bool:
    """No letter of `a` sits in the same spot in `b`: every letter has to change at least once."""
    return all(x != y for x, y in zip(a, b))


def _pick_pair(level: int, rng: random.Random, exclude: set[str]) -> tuple[str, str, int]:
    """(start, target, par). Start and target always differ in every letter (all fallbacks too).
    Prefers a fresh pair at exactly the level's path length."""
    length, path_length, max_tier = LEVELS[level]
    graph, pool = common_graph(length, max_tier), _pool(length, max_tier)
    reuse: tuple[str, str, int] | None = None  # an exact pair that is excluded
    # Fallback: fresh pairs first, then distance closest to path_length, then the shorter one;
    # strict "<" keeps the earliest seen on a full tie.
    closest: tuple[tuple[bool, int, int], str, str] | None = None  # (key, start, target)
    for _ in range(ATTEMPTS):
        start = rng.choice(pool)
        dist = bfs_distances(graph, start)
        dist = {t: d for t, d in dist.items() if all_different(start, t)}  # also drops start itself
        exact = [t for t in pool if dist.get(t) == path_length]
        fresh = [t for t in exact if _key(start, t) not in exclude]
        if fresh:
            return start, rng.choice(fresh), path_length
        if exact and reuse is None:
            reuse = start, rng.choice(exact), path_length
        for t in pool:
            if t in dist:
                key = (_key(start, t) in exclude, abs(dist[t] - path_length), dist[t])
                if closest is None or key < closest[0]:
                    closest = key, start, t
    if reuse:
        return reuse
    if closest is None:
        raise RuntimeError(f"no word ladder found for level {level}")
    (_, _, par), start, target = closest
    return start, target, par


def _path_on(word: str, target: str) -> list[str] | None:
    """Shortest path word..target over every allowed word, common words first; None on a dead end."""
    try:
        # Also raises for a word missing from the graph, which a valid move can't produce.
        return shortest_path(full_graph(len(target)), word, target, _rank)
    except ValueError:
        return None


def _rejected(progress: dict, error: str) -> MoveResult:
    return MoveResult(progress=progress, feedback={}, solved=False, failed=False, mistake=False, error=error)


def _moved(public: dict, progress: dict, path: list[str]) -> MoveResult:
    return MoveResult(
        progress={**progress, "path": path},  # keeps keys other code owns (e.g. "lives_used")
        feedback={},
        solved=path[-1] == public["target"],
        failed=False,  # no fail state: you can only give up
        mistake=False,  # rejected words are never counted
    )


class WordLadder:
    id: GameId = "word_ladder"
    name = "Word ladder"
    description = "Change one letter at a time to turn the start word into the target."
    life_kind = "undo"

    def generate(self, level: int, rng: random.Random, exclude: set[str]) -> Generated:
        if level not in LEVELS:
            raise ValueError(f"level must be 1..10, got {level}")
        start, target, par = _pick_pair(level, rng, exclude)
        length, _, max_tier = LEVELS[level]
        graph = common_graph(length, max_tier)
        return Generated(
            public={"start": start, "target": target, "length": length, "par": par},
            solution={"path": shortest_path(graph, start, target, _rank),
                      "shortest_count": count_shortest_paths(graph, start, target)},
            answer_key=_key(start, target),
        )

    def initial_progress(self, public: dict) -> dict:
        return {"path": [public["start"]]}

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        path = progress["path"]
        raw = move.get("word")
        # A missing or non-string word becomes "" so it fails the "Letters only" check.
        word = raw.strip().lower() if isinstance(raw, str) else ""
        error = self._check_word(public, path, word)
        if error:
            return _rejected(progress, error)
        return _moved(public, progress, [*path, word])

    def use_life(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        """A life undoes the last word. Old progress may carry "undo_used" (the free undo before lives): ignored."""
        path = progress["path"]
        if path[-1] == public["target"]:
            return _rejected(progress, "Game over")
        if len(path) < 2:
            return _rejected(progress, "Nothing to undo")
        return _moved(public, progress, path[:-1])

    def awaiting_life(self, progress: dict) -> bool:
        return False  # never paused: there is no fail state to hold

    def _check_word(self, public: dict, path: list[str], word: str) -> str | None:
        if path[-1] == public["target"]:
            return "Game over"
        if len(path) >= MAX_PATH:
            return "Too many steps"
        if not word.isascii() or not word.isalpha():
            return "Letters only"
        if len(word) != public["length"]:
            return f"Use {public['length']} letters"
        if not is_allowed(word):
            return "Not in word list"
        if sum(a != b for a, b in zip(word, path[-1])) != 1:
            return "Not one letter different"
        return None

    def solve_stats(self, public: dict, progress: dict) -> dict:
        return {"steps": len(progress["path"]) - 1, "par": public["par"]}

    def is_fast_solve(self, elapsed_ms: int, stats: dict) -> bool:
        return elapsed_ms < FAST_MS and stats["steps"] <= stats["par"] + FAST_EXTRA_STEPS

    def reveal(self, solution: dict, progress: dict) -> dict:
        """The solution path, plus a shortest way on from the player's last word if they stopped midway."""
        reveal = {"path": solution["path"], "shortest_count": solution["shortest_count"]}
        start, target = solution["path"][0], solution["path"][-1]
        last = (progress.get("path") or [start])[-1]
        if last not in (start, target):
            reveal["from_last"] = {"word": last, "path": _path_on(last, target)}
        return reveal
