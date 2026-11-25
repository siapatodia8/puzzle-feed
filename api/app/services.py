"""Card logic. Takes an injected session and rng; knows nothing about HTTP."""

import random
from datetime import date, timedelta
from typing import Literal

from sqlalchemy import func, insert, literal, update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.engine.difficulty import LevelState, level_outcome, next_level
from app.engine.interest import WINDOW, recency_scores
from app.engine.lives import MAX_LIVES, lives_left
from app.engine.picker import pick_next_game
from app.engine.signals import card_outcome, card_points, classify_end
from app.engine.streaks import display_streak, record_solve, streak_candidates, streak_slot, streaks_by_day
from app.games import GAMES
from app.games.base import DECLINE_MOVE, Game, GameId, MoveResult
from app.models import Card, Event, GameState, LifeUse, Puzzle, utcnow
from app.schemas import (
    CardOut, EndIn, EndOut, GameOut, LivesOut, MoveOut, PassIn, StatsDay, StatsDayGame, StatsGameOut, StatsOut,
)

NO_LIVES = "No lives left today"


class CardNotFound(Exception):
    pass


class UnknownGame(Exception):
    pass


class CardEnded(Exception):
    """The card is already over, so it takes no more moves."""


class CardNotFinished(Exception):
    """Ended as "completed" before the puzzle was solved."""


def _card(session: Session, card_id: int) -> Card:
    card = session.get(Card, card_id)
    if card is None:
        raise CardNotFound(card_id)
    return card


def _state(session: Session, game: str) -> GameState:
    state = session.get(GameState, game)
    if state is None:
        state = GameState(game=game)
        session.add(state)
        session.flush()
    return state


def _read_state(session: Session, game: str) -> GameState:
    """A game's state for reading: the defaults if it has no row yet (writes nothing)."""
    return session.get(GameState, game) or GameState(game=game)


def _card_out(card: Card, puzzle: Puzzle, streak: int) -> CardOut:
    return CardOut(
        card_id=card.id, game=puzzle.game, level=puzzle.level, streak=streak,
        puzzle=puzzle.public, progress=card.progress, result=card.result, ended=card.ended,
    )


def interest_scores(session: Session) -> dict[GameId, float]:
    """Recompute every game's interest from the newest cards (all sources) and cache it in GameState.

    Does not commit. Reading plain columns (not Card objects) sees updates made earlier in this transaction.
    """
    rows = session.exec(
        select(Puzzle.game, Card.ended, Card.end_reason, Card.signal, Card.result, Card.passed, Card.started,
               Card.liked, Card.showed_less)
        .join(Puzzle, Card.puzzle_id == Puzzle.id)
        .order_by(Card.id.desc()).limit(WINDOW)
    ).all()
    cards = [
        (game, card_points(
            card_outcome(ended=ended, end_reason=end_reason, signal=signal, result=result, passed=passed,
                         started=started),
            liked=liked, showed_less=showed_less))
        for game, ended, end_reason, signal, result, passed, started, liked, showed_less in rows
    ]
    scores = recency_scores(cards)
    for game_id, score in scores.items():
        _state(session, game_id).interest = score
    return scores


def _recent_feed_games(session: Session) -> list[GameId]:
    """The games of the last two feed cards, oldest first. Games-tab cards don't count."""
    newest = session.exec(
        select(Puzzle.game).join(Card, Card.puzzle_id == Puzzle.id)
        .where(Card.source == "feed").order_by(Card.id.desc()).limit(2)
    ).all()
    return list(reversed(newest))


def _solved_counts(session: Session, local_date: str) -> dict[str, int]:
    """Cards solved per game (any source) among the cards of local_date."""
    rows = session.exec(
        select(Puzzle.game, func.count()).join(Card, Card.puzzle_id == Puzzle.id)
        .where(Card.result == "solved", Card.local_date == local_date).group_by(Puzzle.game)
    ).all()
    return dict(rows)


def _streak_forced(session: Session, local_date: str, recent: list[GameId]) -> list[GameId]:
    """The feed's streak slot for its next card: [game] or []. Counts today's feed cards made so far."""
    feed_games = session.exec(
        select(Puzzle.game).join(Card, Card.puzzle_id == Puzzle.id)
        .where(Card.source == "feed", Card.local_date == local_date)
    ).all()
    streaks = {}
    for game_id in GAMES:
        state = _read_state(session, game_id)
        streaks[game_id] = (state.streak_days, state.streak_last_date)
    candidates = streak_candidates(streaks, local_date, set(_solved_counts(session, local_date)),
                                   set(feed_games), recent)
    slot = streak_slot(len(feed_games), candidates)
    return [slot] if slot else []


def serve_cards(session: Session, rng: random.Random, count: int, source: str,
                local_date: str, game: GameId | None = None) -> list[CardOut]:
    """Games-tab (and tests) name the game; the feed fills streak slots, else picks each card by interest."""
    cards = []
    for _ in range(count):
        if game is None:
            # recent and today's feed cards include cards served earlier in this call
            recent = _recent_feed_games(session)
            forced = _streak_forced(session, local_date, recent)
            game_id = pick_next_game(interest_scores(session), recent, forced, rng)
        else:
            game_id = game
        impl = GAMES[game_id]
        state = _state(session, game_id)
        level = state.level
        exclude = set(session.exec(
            select(Puzzle.answer_key).where(Puzzle.game == game_id, Puzzle.answer_key.is_not(None))
        ).all())
        made = impl.generate(level, rng, exclude)
        puzzle = Puzzle(game=game_id, level=level, public=made.public,
                        solution=made.solution, answer_key=made.answer_key)
        session.add(puzzle)
        session.flush()
        card = Card(puzzle_id=puzzle.id, source=source, local_date=local_date,
                    progress=impl.initial_progress(puzzle.public))
        session.add(card)
        session.flush()
        cards.append(_card_out(card, puzzle, display_streak(state.streak_days, state.streak_last_date, local_date)))
    session.commit()
    return cards


def serve_game_card(session: Session, rng: random.Random, game: str, local_date: str) -> CardOut:
    """One Games-tab card of the named game, at its level. No streak slots, no picker."""
    if game not in GAMES:
        raise UnknownGame(game)
    return serve_cards(session, rng, 1, "games_tab", local_date, game=game)[0]


def list_games(session: Session, local_date: str) -> list[GameOut]:
    """Every registered game in GAMES order, with its live streak, best streak, level and solves on local_date."""
    solved = _solved_counts(session, local_date)
    out = []
    for game_id, impl in GAMES.items():
        state = _read_state(session, game_id)
        out.append(GameOut(
            game=game_id, name=impl.name, description=impl.description,
            streak=display_streak(state.streak_days, state.streak_last_date, local_date),
            best_streak=state.best_streak, level=state.level, solved_today=solved.get(game_id, 0),
        ))
    return out


CALENDAR_DAYS = 371  # 53 weeks, ending on the request's local date


def _difficulty(level: int) -> str:
    return "easy" if level <= 3 else "medium" if level <= 7 else "hard"


def get_stats(session: Session, local_date: str) -> StatsOut:
    """Totals, the per-game table and the calendar's days, all computed from cards and game state."""
    solves = session.exec(
        select(Puzzle.game, Puzzle.level, Card.local_date).join(Card, Card.puzzle_id == Puzzle.id)
        .where(Card.result == "solved")
    ).all()
    # Solves and fails come from the card's recorded result (so one whose /end never landed still counts);
    # only a give up needs its /end. Solved cards are `solves`, so `solved` and `win_rate` agree.
    fails = session.exec(select(func.count()).select_from(Card).where(Card.result == "failed")).one()
    gave_up = session.exec(
        select(func.count()).select_from(Card).where(Card.signal == "gave_up", Card.result.is_(None))
    ).one()

    buckets: dict[str, dict[str, int]] = {g: {"easy": 0, "medium": 0, "hard": 0} for g in GAMES}
    per_day: dict[str, dict[str, int]] = {g: {} for g in GAMES}  # game -> date -> puzzles solved
    for game, level, day in solves:
        buckets[game][_difficulty(level)] += 1
        per_day[game][day] = per_day[game].get(day, 0) + 1

    per_game, best = [], 0
    for game_id, impl in GAMES.items():
        state = _read_state(session, game_id)
        best = max(best, state.best_streak)
        per_game.append(StatsGameOut(
            game=game_id, name=impl.name, level=state.level, best_streak=state.best_streak,
            streak=display_streak(state.streak_days, state.streak_last_date, local_date), **buckets[game_id]))

    first = (date.fromisoformat(local_date) - timedelta(days=CALENDAR_DAYS - 1)).isoformat()
    streaks = {g: streaks_by_day(per_day[g]) for g in GAMES}  # from every solve, so older ones still count
    days = [
        StatsDay(date=day, games=[
            StatsDayGame(game=g, solved=per_day[g][day], streak=streaks[g][day]) for g in GAMES if day in per_day[g]])
        for day in sorted({d for g in GAMES for d in per_day[g]}) if first <= day <= local_date
    ]
    ended = len(solves) + fails + gave_up
    return StatsOut(solved=len(solves), win_rate=len(solves) / ended if ended else 0, best_streak=best,
                    per_game=per_game, days=days)


def _record_solve(state: GameState, solved_date: str) -> None:
    state.streak_days, state.streak_last_date = record_solve(state.streak_days, state.streak_last_date, solved_date)
    state.best_streak = max(state.best_streak, state.streak_days)


def _lives_used(session: Session, local_date: str) -> int:
    return session.exec(select(func.count()).select_from(LifeUse).where(LifeUse.local_date == local_date)).one()


def get_lives(session: Session, local_date: str) -> LivesOut:
    used = min(_lives_used(session, local_date), MAX_LIVES)
    return LivesOut(max=MAX_LIVES, used=used, left=lives_left(used))


def _spend_life(session: Session, card: Card, game: str, kind: str, local_date: str) -> bool:
    """Log one life on local_date in the day's next slot, only if one is left. Does not commit.

    False = none left: nothing is written and the session is rolled back. The count and the insert are one
    statement, and two requests that counted the same uses both want the same slot; the unique
    (local_date, slot) lets only one in, on any database.
    """
    used = (select(func.count()).select_from(LifeUse).where(LifeUse.local_date == local_date)
            .scalar_subquery())
    try:
        spent = session.execute(
            insert(LifeUse).from_select(
                ["local_date", "slot", "card_id", "game", "kind", "created_at"],
                select(literal(local_date), used + 1, literal(card.id), literal(game), literal(kind),
                       literal(utcnow(), LifeUse.__table__.c.created_at.type)).where(used < MAX_LIVES),
            )
        )
    except IntegrityError:  # another request took this slot first
        session.rollback()
        return False
    if spent.rowcount != 1:
        session.rollback()
        return False
    return True


def _decline(impl: Game, puzzle: Puzzle, progress: dict) -> MoveResult | None:
    """The game's DECLINE_MOVE on a card waiting for a life; None if it isn't waiting (or refuses)."""
    if not impl.awaiting_life(progress):
        return None
    declined = impl.apply_move(puzzle.public, puzzle.solution, progress, DECLINE_MOVE)
    return None if declined.error else declined


def _settle_if_no_lives(impl: Game, puzzle: Puzzle, result: MoveResult, left: int) -> MoveResult:
    """A game paused on "use a life to keep going?" with no life left today declines at once.
    The move's own feedback (e.g. the last guess's marks) is kept."""
    declined = _decline(impl, puzzle, result.progress) if left == 0 else None
    if declined is None:
        return result
    return MoveResult(progress=declined.progress, feedback={**result.feedback, **declined.feedback},
                      solved=declined.solved, failed=declined.failed,
                      mistake=result.mistake or declined.mistake)


def _record(session: Session, card: Card, game: str, result: MoveResult) -> None:
    """Write a valid move's result onto the card and its game's state. Does not commit."""
    card.progress = result.progress  # a new object, so SQLAlchemy sees the change
    card.started = True
    card.mistakes += int(result.mistake)
    state = _state(session, game)
    if result.solved:
        if card.result != "solved":  # a streak counts the card's own local date, once per day
            _record_solve(state, card.local_date)
        card.result = "solved"
    elif result.failed:
        card.result = "failed"
    state.started = True
    if card.result is not None:  # a recorded result is the card's outcome even if /end never arrives
        interest_scores(session)


def apply_move(session: Session, card_id: int, move: dict, local_date: str, life: bool = False) -> MoveOut:
    """A game move, or with `life` the game's use_life, paid with one of local_date's lives."""
    card = _card(session, card_id)
    if card.ended:
        raise CardEnded(card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    impl = GAMES[puzzle.game]
    left = lives_left(_lives_used(session, local_date))

    def out(result: MoveResult, left: int) -> MoveOut:
        return MoveOut(progress=card.progress, feedback=result.feedback, solved=result.solved,
                       failed=result.failed, error=result.error, lives_left=left)

    # A card waiting for a life on a day with none left can only fail: whatever the move, decline it.
    declined = _decline(impl, puzzle, card.progress) if left == 0 else None
    if declined is not None:
        _record(session, card, puzzle.game, declined)
        session.commit()
        return out(declined, 0)
    no_lives = MoveResult(progress=card.progress, feedback={}, solved=False, failed=False, mistake=False,
                          error=NO_LIVES)
    if life and left == 0:
        return out(no_lives, 0)
    play = impl.use_life if life else impl.apply_move
    result = play(puzzle.public, puzzle.solution, card.progress, move)
    if result.error:
        return out(result, left)
    lives_used = card.progress.get("lives_used", 0)  # services own this key; games keep it, this makes sure
    if life:
        if not _spend_life(session, card, puzzle.game, impl.life_kind, local_date):
            return out(no_lives, 0)  # another request spent the last life (or took this slot) first
        lives_used, left = lives_used + 1, left - 1
    if lives_used:
        result.progress = {**result.progress, "lives_used": lives_used}
    result = _settle_if_no_lives(impl, puzzle, result, left)
    _record(session, card, puzzle.game, result)
    session.commit()
    return out(result, left)


def _end_out(card: Card, puzzle: Puzzle) -> EndOut:
    return EndOut(signal=card.signal, level_before=card.level_before, level_after=card.level_after,
                  reveal=GAMES[puzzle.game].reveal(puzzle.solution, card.progress))


def end_card(session: Session, card_id: int, body: EndIn) -> EndOut:
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    if card.ended:  # the first /end froze the outcome; later calls only read it back
        return _end_out(card, puzzle)
    impl = GAMES[puzzle.game]
    declined = _decline(impl, puzzle, card.progress) if body.reason == "gave_up" else None
    if declined is not None:  # giving up while offered a life declines it: the card fails
        _record(session, card, puzzle.game, declined)
    if body.reason == "completed" and card.result is None:
        raise CardNotFinished(card_id)
    signal = classify_end(card.result, body.reason)
    fast = (signal == "solve" and not card.progress.get("lives_used")  # a solve that used a life is never fast
            and impl.is_fast_solve(body.elapsed_ms, impl.solve_stats(puzzle.public, card.progress)))
    state = _state(session, puzzle.game)
    before = LevelState(state.level, state.fast_in_a_row)
    after = next_level(before, level_outcome(signal, fast, started=card.started))
    # Claim the end atomically: only one of several in-flight requests can flip ended False -> True.
    claimed = session.execute(
        update(Card).where(Card.id == card_id, Card.ended.is_(False))
        .values(ended=True, end_reason=body.reason, signal=signal,
                level_before=before.level, level_after=after.level)
    )
    if claimed.rowcount == 0:  # another request ended it first: read its outcome back
        session.rollback()
        session.refresh(card)
        return _end_out(card, puzzle)
    state.level, state.fast_in_a_row = after.level, after.fast_in_a_row
    session.add(Event(card_id=card_id, game=puzzle.game, type=signal, elapsed_ms=body.elapsed_ms,
                      mistakes=card.mistakes, local_date=body.local_date))
    interest_scores(session)
    session.commit()
    session.refresh(card)
    return _end_out(card, puzzle)


def pass_card(session: Session, card_id: int, body: PassIn) -> None:
    """Log that the card was scrolled past. It stays in play; once it is over a pass is ignored."""
    card = _card(session, card_id)
    if card.ended or card.result is not None:
        return
    claimed = session.execute(
        update(Card)
        .where(Card.id == card_id, Card.passed.is_(False), Card.ended.is_(False), Card.result.is_(None))
        .values(passed=True)
    )
    if claimed.rowcount == 0:  # already passed, or it ended / was solved since we read it
        session.rollback()
        return
    puzzle = session.get(Puzzle, card.puzzle_id)
    session.add(Event(card_id=card_id, game=puzzle.game, type="pass", elapsed_ms=body.elapsed_ms,
                      local_date=body.local_date))
    interest_scores(session)
    session.commit()


Kind = Literal["like", "show_less"]
_FLAGS = {"like": Card.liked, "show_less": Card.showed_less}
_UNDO_EVENT = {"like": "unlike", "show_less": "undo_show_less"}
_OTHER: dict[str, Kind] = {"like": "show_less", "show_less": "like"}


def _flip(session: Session, card: Card, game: str, kind: Kind, on: bool, local_date: str) -> bool:
    """Atomically flip a reaction flag and log it; False (nothing written) if it was already so.

    Does not commit. The event log is append-only: undoing adds an event, never removes one.
    """
    flag = _FLAGS[kind]
    claimed = session.execute(
        update(Card).where(Card.id == card.id, flag.is_(not on)).values({flag.key: on})
    )
    if claimed.rowcount == 0:
        return False
    session.add(Event(card_id=card.id, game=game, type=kind if on else _UNDO_EVENT[kind], local_date=local_date))
    return True


def react(session: Session, card_id: int, kind: Kind, local_date: str) -> None:
    """Like / show less. The two exclude each other: the other one is undone first, in one transaction."""
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    _flip(session, card, puzzle.game, _OTHER[kind], False, local_date)
    if not _flip(session, card, puzzle.game, kind, True, local_date):
        session.rollback()  # lost the race: the other request already reacted
        return
    interest_scores(session)
    session.commit()


def undo_react(session: Session, card_id: int, kind: Kind, local_date: str) -> None:
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    if _flip(session, card, puzzle.game, kind, False, local_date):
        interest_scores(session)
        session.commit()
    else:
        session.rollback()
