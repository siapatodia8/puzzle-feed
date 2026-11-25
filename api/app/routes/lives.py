from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import services
from app.db import get_session
from app.schemas import LivesOut, LocalDate

router = APIRouter(prefix="/lives")


@router.get("")
def lives(local_date: Annotated[LocalDate, Query()], session: Session = Depends(get_session)) -> LivesOut:
    return services.get_lives(session, local_date)
