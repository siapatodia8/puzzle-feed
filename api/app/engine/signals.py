"""What a card's play tells the engine: one signal per card, and its interest points."""

from typing import Literal

EndSignal = Literal["solve", "fail", "gave_up"]
PassSignal = Literal["skip", "weak_skip"]
Signal = EndSignal | PassSignal

POINTS: dict[str, float] = {
    "solve": 1, "fail": 0, "gave_up": 0, "skip": -1, "weak_skip": -0.5, "like": 3, "show_less": -3,
}


def classify_end(result: str | None, reason: str) -> EndSignal:
    """The signal of an /end. A recorded result beats the reason (a solved card that gave up still solved)."""
    if result == "solved":
        return "solve"
    if result == "failed":
        return "fail"
    if reason == "gave_up":
        return "gave_up"
    raise ValueError(f"no signal for result={result!r} reason={reason!r}")


def classify_pass(started: bool) -> PassSignal:
    """Scrolled past while in play: a skip, or a weak skip once a valid move was made."""
    return "weak_skip" if started else "skip"


def card_outcome(*, ended: bool, end_reason: str | None, signal: str | None, result: str | None,
                 passed: bool, started: bool) -> Signal | None:
    """A card's outcome for learning, in order: its /end, else its move result, else its pass, else none."""
    if ended:
        if end_reason == "moved_on":  # rows ended by scrolling past, before passes existed
            return "skip"
        if signal:
            return signal
        if result is None and end_reason != "gave_up":
            return None  # an unknown old end reason: nothing to learn from
        return classify_end(result, end_reason or "")
    if result == "solved":
        return "solve"
    if result == "failed":
        return "fail"
    if passed:
        return classify_pass(started)
    return None


def card_points(outcome: Signal | None, *, liked: bool, showed_less: bool) -> float:
    """Interest points of one card: its outcome plus its current reaction."""
    points = POINTS[outcome] if outcome else 0
    if liked:
        points += POINTS["like"]
    if showed_less:
        points += POINTS["show_less"]
    return points
