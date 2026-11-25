from random import Random
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session

from app import services
from app.db import get_rng, get_session
from app.schemas import CardOut, GameOut, LocalDate

router = APIRouter(prefix="/games")

LocalDateQuery = Annotated[LocalDate, Query()]


@router.get("")
def games(local_date: LocalDateQuery, session: Session = Depends(get_session)) -> list[GameOut]:
    return services.list_games(session, local_date)


@router.get("/{game}/puzzle")
def puzzle(game: str, local_date: LocalDateQuery, session: Session = Depends(get_session),
           rng: Random = Depends(get_rng)) -> CardOut:
    try:
        return services.serve_game_card(session, rng, game, local_date)
    except services.UnknownGame:
        raise HTTPException(404, "Unknown game")
