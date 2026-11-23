"""Registry of games. A new game is one entry here plus a screen in the web app."""

from app.games.base import Game, GameId
from app.games.word_guess import WordGuess

GAMES: dict[GameId, Game] = {
    "word_guess": WordGuess(),
}
