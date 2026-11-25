"""Daily lives: a few per local day, shared by every game. What a life buys is each game's own `use_life`."""

MAX_LIVES = 3  # lives per local date; they come back at local midnight (a new local_date)


def lives_left(used: int) -> int:
    """Lives still to spend on a day that has already spent `used`."""
    return max(MAX_LIVES - used, 0)
