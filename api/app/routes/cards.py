from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app import services
from app.db import get_session
from app.schemas import EndIn, EndOut, MoveIn, MoveOut, ReactIn, RevealOut

router = APIRouter(prefix="/cards")


@router.post("/{card_id}/move")
def move(card_id: int, body: MoveIn, session: Session = Depends(get_session)) -> MoveOut:
    try:
        return services.apply_move(session, card_id, body.move, body.local_date)
    except services.CardNotFound:
        raise HTTPException(404, "Card not found")
    except services.CardEnded:
        raise HTTPException(409, "Card already ended")


@router.post("/{card_id}/end")
def end(card_id: int, body: EndIn, session: Session = Depends(get_session)) -> EndOut:
    try:
        return services.end_card(session, card_id, body)
    except services.CardNotFound:
        raise HTTPException(404, "Card not found")
    except services.CardNotFinished:
        raise HTTPException(409, "Puzzle is not finished")


@router.get("/{card_id}/reveal")
def reveal(card_id: int, session: Session = Depends(get_session)) -> RevealOut:
    try:
        return RevealOut(reveal=services.reveal_card(session, card_id))
    except services.CardNotFound:
        raise HTTPException(404, "Card not found")
    except services.CardNotEnded:
        raise HTTPException(409, "Card is not over")


def _react(card_id: int, kind: Literal["like", "show_less"], body: ReactIn, session: Session) -> None:
    try:
        services.react(session, card_id, kind, body.local_date)
    except services.CardNotFound:
        raise HTTPException(404, "Card not found")


@router.post("/{card_id}/like")
def like(card_id: int, body: ReactIn, session: Session = Depends(get_session)) -> None:
    _react(card_id, "like", body, session)


@router.post("/{card_id}/show-less")
def show_less(card_id: int, body: ReactIn, session: Session = Depends(get_session)) -> None:
    _react(card_id, "show_less", body, session)


def _undo(card_id: int, kind: Literal["like", "show_less"], body: ReactIn, session: Session) -> None:
    try:
        services.undo_react(session, card_id, kind, body.local_date)
    except services.CardNotFound:
        raise HTTPException(404, "Card not found")


@router.delete("/{card_id}/like")
def unlike(card_id: int, body: ReactIn, session: Session = Depends(get_session)) -> None:
    _undo(card_id, "like", body, session)


@router.delete("/{card_id}/show-less")
def undo_show_less(card_id: int, body: ReactIn, session: Session = Depends(get_session)) -> None:
    _undo(card_id, "show_less", body, session)
