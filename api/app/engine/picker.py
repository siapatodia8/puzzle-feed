"""Which game the feed serves next."""

import random

from app.games.base import GameId

EXPLORE = 0.2  # chance of a uniform pick, so low-scoring games still come back


def pick_next_game(scores: dict[GameId, float], recent: list[GameId], forced: list[GameId],
                   rng: random.Random) -> GameId:
    """recent: the last feed cards' games, oldest to newest. Never a third of the same game in a row."""
    if forced:
        return forced[0]
    games = list(scores)
    if len(recent) >= 2 and recent[-1] == recent[-2]:
        games = [g for g in games if g != recent[-1]] or games
    if rng.random() < EXPLORE:
        return rng.choice(games)
    return rng.choices(games, weights=[max(scores[g], 0) + 1 for g in games])[0]
