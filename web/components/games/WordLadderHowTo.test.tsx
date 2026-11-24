import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import WordLadderHowTo from "@/components/games/WordLadderHowTo";

const looks = (word: string) =>
  [...screen.getByRole("img", { name: word }).querySelectorAll("[data-mark], [data-state]")].map(
    (t) => (t as HTMLElement).dataset.mark ?? (t as HTMLElement).dataset.state,
  );

test("the key says pink is a letter already in its spot in the bottom word", () => {
  render(<WordLadderHowTo />);
  expect(screen.getByText("A letter already in its spot in the bottom word")).toBeInTheDocument();
});

test("the COLD to WARM example follows the pink rule: letters in WARM's spots stay pink", () => {
  render(<WordLadderHowTo />);
  expect(looks("COLD")).toEqual(["start", "start", "start", "start"]);
  expect(looks("CORD")).toEqual(["miss", "miss", "present", "miss"]);
  expect(looks("CARD")).toEqual(["miss", "present", "present", "miss"]);
  expect(looks("WARD")).toEqual(["present", "present", "present", "miss"]);
  expect(looks("WARM")).toEqual(["hit", "hit", "hit", "hit"]);
});
