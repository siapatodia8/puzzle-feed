"""Registry of games. A new game is one entry here plus a screen in the web app."""

from app.games.base import Game, GameId
from app.games.mini_sudoku import MiniSudoku
from app.games.word_guess import WordGuess
from app.games.word_ladder import WordLadder

GAMES: dict[GameId, Game] = {
    "word_guess": WordGuess(),
    "word_ladder": WordLadder(),
    "mini_sudoku": MiniSudoku(),
}
