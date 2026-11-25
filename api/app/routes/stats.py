from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import services
from app.db import get_session
from app.schemas import LocalDate, StatsOut

router = APIRouter(prefix="/stats")


@router.get("")
def stats(local_date: Annotated[LocalDate, Query()], session: Session = Depends(get_session)) -> StatsOut:
    return services.get_stats(session, local_date)
