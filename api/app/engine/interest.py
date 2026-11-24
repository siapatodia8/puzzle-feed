"""Interest: a recency-weighted score per game over the newest cards."""

from collections.abc import Iterable

from app.games import GAMES
from app.games.base import GameId

DECAY = 0.9
WINDOW = 30


def recency_scores(cards: list[tuple[GameId, float]], decay: float = DECAY, window: int = WINDOW,
                   games: Iterable[GameId] = tuple(GAMES)) -> dict[GameId, float]:
    """cards: (game, points), newest first, over all games. Card i (0 = newest) weighs decay**i;
    only the newest `window` cards count. Every game gets a key; scores may be negative."""
    scores: dict[GameId, float] = {game: 0.0 for game in games}
    for age, (game, points) in enumerate(cards[:window]):
        scores[game] = scores.get(game, 0.0) + points * decay ** age
    return scores
