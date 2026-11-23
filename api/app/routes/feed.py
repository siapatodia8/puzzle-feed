from random import Random
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import services
from app.db import get_rng, get_session
from app.schemas import LOCAL_DATE_PATTERN, CardOut

router = APIRouter()


@router.get("/feed/next")
def feed_next(
    local_date: Annotated[str, Query(pattern=LOCAL_DATE_PATTERN)],
    count: Annotated[int, Query(ge=1, le=10)] = 2,
    session: Session = Depends(get_session),
    rng: Random = Depends(get_rng),
) -> list[CardOut]:
    return services.serve_cards(session, rng, count, "feed", local_date)
