"""Card logic. Takes an injected session and rng; knows nothing about HTTP."""

import random
from typing import Literal

from sqlalchemy import func, update
from sqlmodel import Session, select

from app.games import GAMES
from app.games.base import GameId
from app.models import Card, Event, GameState, Puzzle
from app.schemas import CardOut, EndIn, EndOut, MoveOut, PassIn


class CardNotFound(Exception):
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


def _card_out(card: Card, puzzle: Puzzle) -> CardOut:
    return CardOut(
        card_id=card.id, game=puzzle.game, level=puzzle.level,
        streak=0,  # until Task 11
        puzzle=puzzle.public, progress=card.progress, result=card.result, ended=card.ended,
    )


def _alternate(served: int) -> GameId:
    """Temporary feed order by cards ever served: word guess, word ladder, word guess, ..."""
    return "word_guess" if served % 2 == 0 else "word_ladder"


def serve_cards(session: Session, rng: random.Random, count: int, source: str,
                local_date: str, game: GameId | None = None) -> list[CardOut]:
    served = session.exec(select(func.count()).select_from(Card)).one()
    cards = []
    for i in range(count):
        game_id: GameId = game or _alternate(served + i)  # Task 8 replaces this with the picker
        impl = GAMES[game_id]
        level = _state(session, game_id).level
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
        cards.append(_card_out(card, puzzle))
    session.commit()
    return cards


def apply_move(session: Session, card_id: int, move: dict, local_date: str) -> MoveOut:
    card = _card(session, card_id)
    if card.ended:
        raise CardEnded(card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    result = GAMES[puzzle.game].apply_move(puzzle.public, puzzle.solution, card.progress, move)
    if not result.error:
        card.progress = result.progress  # a new object, so SQLAlchemy sees the change
        card.started = True
        card.mistakes += int(result.mistake)
        if result.solved:
            card.result = "solved"
        elif result.failed:
            card.result = "failed"
        _state(session, puzzle.game).started = True
        session.commit()
    return MoveOut(progress=card.progress, feedback=result.feedback, solved=result.solved,
                   failed=result.failed, error=result.error)


def _end_out(card: Card, puzzle: Puzzle) -> EndOut:
    return EndOut(signal=card.signal, level_before=card.level_before, level_after=card.level_after,
                  reveal=GAMES[puzzle.game].reveal(puzzle.solution, card.progress))


def end_card(session: Session, card_id: int, body: EndIn) -> EndOut:
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    if card.ended:  # the first /end froze the outcome; later calls only read it back
        return _end_out(card, puzzle)
    if body.reason == "completed" and card.result is None:
        raise CardNotFinished(card_id)
    level = _state(session, puzzle.game).level  # Task 8 changes level and sets the signal
    # Claim the end atomically: only one of several in-flight requests can flip ended False -> True.
    claimed = session.execute(
        update(Card).where(Card.id == card_id, Card.ended.is_(False))
        .values(ended=True, end_reason=body.reason, signal=None, level_before=level, level_after=level)
    )
    if claimed.rowcount == 0:  # another request ended it first: read its outcome back
        session.rollback()
        session.refresh(card)
        return _end_out(card, puzzle)
    session.add(Event(card_id=card_id, game=puzzle.game, type="end", elapsed_ms=body.elapsed_ms,
                      mistakes=card.mistakes, local_date=body.local_date))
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
    session.commit()


def undo_react(session: Session, card_id: int, kind: Kind, local_date: str) -> None:
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    if _flip(session, card, puzzle.game, kind, False, local_date):
        session.commit()
    else:
        session.rollback()
