from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import db
from app.routes import cards, feed, games, lives, stats


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    db.init_db(db.engine)
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(feed.router)
app.include_router(cards.router)
app.include_router(games.router)
app.include_router(stats.router)
app.include_router(lives.router)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True}
