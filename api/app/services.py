"""Card logic. Takes an injected session and rng; knows nothing about HTTP."""

import random
from typing import Literal

from sqlalchemy import update
from sqlmodel import Session, select

from app.games import GAMES
from app.games.base import GameId
from app.models import Card, Event, GameState, Puzzle
from app.schemas import CardOut, EndIn, EndOut, MoveOut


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


def serve_cards(session: Session, rng: random.Random, count: int, source: str,
                local_date: str, game: GameId | None = None) -> list[CardOut]:
    game_id: GameId = game or "word_guess"  # Task 8 replaces this with the picker
    impl = GAMES[game_id]
    level = _state(session, game_id).level
    cards = []
    for _ in range(count):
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
                  reveal=GAMES[puzzle.game].reveal(puzzle.solution))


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
        .values(ended=True, signal=None, level_before=level, level_after=level)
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


def react(session: Session, card_id: int, kind: Literal["like", "show_less"], local_date: str) -> None:
    card = _card(session, card_id)
    puzzle = session.get(Puzzle, card.puzzle_id)
    flag = Card.liked if kind == "like" else Card.showed_less
    # Claim the reaction atomically so two requests in flight write one event.
    claimed = session.execute(update(Card).where(Card.id == card_id, flag.is_(False)).values({flag.key: True}))
    if claimed.rowcount == 0:
        session.rollback()
        return
    session.add(Event(card_id=card_id, game=puzzle.game, type=kind, local_date=local_date))
    session.commit()
