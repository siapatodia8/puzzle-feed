"""One-off tool: build api/data/words/{tier1,tier2,tier3,allowed}.txt from SCOWL.

Usage: uv run python scripts/build_wordlists.py <scowl_final_dir>

Reads only english-words.<size> and american-words.<size> (American spelling),
as latin-1. Never writes SCOWL files into the repo.
"""

import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "words"
WORD = re.compile(r"^[a-z]{3,6}$")
TIERS = {"tier1": (10, 20), "tier2": (35,), "tier3": (40, 50)}
ALLOWED_SIZES = (10, 20, 35, 40, 50, 55, 60, 70)


def read_size(final_dir: Path, size: int) -> set[str]:
    found: set[str] = set()
    for prefix in ("english-words", "american-words"):
        path = final_dir / f"{prefix}.{size}"
        for line in path.read_text(encoding="latin-1").splitlines():
            word = line.strip()
            if WORD.match(word):
                found.add(word)
    return found


def read_blocklist() -> set[str]:
    lines = (OUT / "blocklist.txt").read_text(encoding="utf-8").splitlines()
    return {s for line in lines if (s := line.strip()) and not s.startswith("#")}


def write(name: str, words: set[str]) -> None:
    (OUT / f"{name}.txt").write_text("".join(f"{w}\n" for w in sorted(words)), encoding="utf-8")


def main(final_dir: Path) -> None:
    blocked = read_blocklist()
    taken: set[str] = set()  # words already placed in a lower tier
    for name, sizes in TIERS.items():
        tier = set().union(*(read_size(final_dir, s) for s in sizes)) - blocked - taken
        taken |= tier
        write(name, tier)
        print(name, len(tier))
    allowed = set().union(*(read_size(final_dir, s) for s in ALLOWED_SIZES)) - blocked
    write("allowed", allowed)
    print("allowed", len(allowed))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
