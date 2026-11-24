import re
from pathlib import Path

import pytest

from app.words import allowed_words, is_allowed, is_inflected, words

BLOCKLIST = Path(__file__).resolve().parent.parent / "data" / "words" / "blocklist.txt"


def test_tier1_five_letter_nonempty():
    tier1 = words(5, 1)
    assert len(tier1) > 300
    assert all(re.fullmatch(r"[a-z]{5}", w) for w in tier1)


def test_tiers_cumulative():
    assert set(words(5, 1)) < set(words(5, 2)) <= set(words(5, 3))


def test_allowed():
    assert is_allowed("crane") is True
    assert is_allowed("zzzzz") is False


def test_answers_are_allowed():
    for w in words(4, 3) + words(5, 3) + words(6, 3):
        assert is_allowed(w), w


def test_american_spelling():
    assert is_allowed("color") and "color" in words(5, 1)
    assert is_allowed("center") and "center" in words(6, 1)
    assert is_allowed("colour") is False


def test_blocklist_applied():
    lines = [line.strip() for line in BLOCKLIST.read_text(encoding="utf-8").splitlines()]
    blocked = [line for line in lines if line and not line.startswith("#")]
    assert blocked
    answers = {w for n in range(3, 7) for w in words(n, 3)}
    for w in blocked:
        assert w not in answers, w
        assert not is_allowed(w), w


@pytest.mark.parametrize("bad_tier", [0, 4])
def test_words_rejects_bad_tier(bad_tier):
    with pytest.raises(ValueError):
        words(5, bad_tier)


def test_is_inflected():
    for word in ("areas", "acts", "acted", "aged"):
        assert is_inflected(word) is True, word
    for word in ("house", "crane", "glass"):
        assert is_inflected(word) is False, word
    # Known false positive of the suffix heuristic: "fee" is a word (see STATUS.md "Later").
    assert is_inflected("feed") is True


def test_is_inflected_uses_injected_list():
    assert is_inflected("cats", allowed=lambda w: w == "cat") is True
    assert is_inflected("cats", allowed=lambda w: False) is False


def test_allowed_words():
    four = allowed_words(4)
    assert "cold" in four
    assert four == sorted(four)
    assert all(len(w) == 4 for w in four)
    assert set(words(4, 3)) <= set(four)
    assert all(is_allowed(w) for w in four)
