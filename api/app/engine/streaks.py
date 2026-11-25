"""Daily streaks per game, and the feed's streak slots. Dates are local "YYYY-MM-DD" strings."""

from collections.abc import Iterable, Mapping, Sequence
from datetime import date, timedelta

from app.games.base import GameId

FIRST_SLOTS = 3  # the first 3 feed cards of a day go to the longest live streaks
STREAK_SPREAD_EVERY = 2  # after those, one more streak game every N feed cards


def _next_day(day: str) -> str:
    return (date.fromisoformat(day) + timedelta(days=1)).isoformat()


def record_solve(streak_days: int, last_date: str | None, solved_date: str) -> tuple[int, str]:
    """A solve on solved_date: same day as last_date -> unchanged, the next day -> +1, else -> 1.

    A solve dated before last_date (an older card solved late) changes nothing.
    """
    if last_date is not None and solved_date <= last_date:
        return streak_days, last_date
    if last_date is not None and solved_date == _next_day(last_date):
        return streak_days + 1, solved_date
    return 1, solved_date


def display_streak(streak_days: int, last_date: str | None, today: str) -> int:
    """The live streak: kept while the last solve was today or yesterday, else 0."""
    if last_date is not None and (last_date == today or _next_day(last_date) == today):
        return streak_days
    return 0


def streaks_by_day(solve_dates: Iterable[str]) -> dict[str, int]:
    """Each solve day -> the streak that ended that day: consecutive solve days counted back from it."""
    out: dict[str, int] = {}
    previous: str | None = None
    for day in sorted(set(solve_dates)):
        out[day] = out[previous] + 1 if previous is not None and _next_day(previous) == day else 1
        previous = day
    return out


def streak_candidates(streaks: Mapping[GameId, tuple[int, str | None]], today: str, solved_today: set[GameId],
                      shown_today: set[GameId], recent: Sequence[GameId] = ()) -> list[GameId]:
    """Games the feed still owes a streak card today, longest live streak first (ties: the mapping's order).

    streaks: game -> (streak_days, last_date), in GAMES order. shown_today: games of today's FEED cards.
    recent: the last feed cards' games, oldest first; a game that would be a third in a row waits.
    """
    blocked = recent[-1] if len(recent) >= 2 and recent[-1] == recent[-2] else None
    live = [(display_streak(days, last, today), game) for game, (days, last) in streaks.items()]
    return [game for _, game in sorted(
        ((streak, game) for streak, game in live
         if streak > 0 and game not in solved_today and game not in shown_today and game != blocked),
        key=lambda item: -item[0])]  # sorted() is stable: ties keep GAMES order


def streak_slot(feed_cards_today: int, candidates: list[GameId]) -> GameId | None:
    """The game this feed card must be, if any: the first 3 cards of the day, then cards 4, 6, 8, ..."""
    if not candidates:
        return None
    if feed_cards_today < FIRST_SLOTS or (feed_cards_today - FIRST_SLOTS) % STREAK_SPREAD_EVERY == 1:
        return candidates[0]
    return None
