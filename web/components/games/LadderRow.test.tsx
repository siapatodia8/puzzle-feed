import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import LadderRow, { wordKinds } from "@/components/games/LadderRow";

const looks = (word: string) =>
  [...screen.getByRole("listitem", { name: word }).querySelectorAll("[data-mark], [data-state]")].map(
    (t) => (t as HTMLElement).dataset.mark ?? (t as HTMLElement).dataset.state,
  );

test("a step marks every letter already in its spot in the target pink: PEN toward PET has P and E", () => {
  render(<LadderRow word="pen" kind="step" target="pet" />);
  expect(looks("PEN")).toEqual(["present", "present", "miss"]);
});

test("a letter that is in the target but in another spot is not pink: TEN toward PET has only E", () => {
  render(<LadderRow word="ten" kind="step" target="pet" />);
  expect(looks("TEN")).toEqual(["miss", "present", "miss"]);
});

test("a step with nothing in place has no pink", () => {
  render(<LadderRow word="tin" kind="step" target="pet" />);
  expect(looks("TIN")).toEqual(["miss", "miss", "miss"]);
});

test("a step without a target has no pink", () => {
  render(<LadderRow word="pen" kind="step" />);
  expect(looks("PEN")).toEqual(["miss", "miss", "miss"]);
});

test("the start and hit rows ignore the target", () => {
  render(
    <>
      <LadderRow word="pin" kind="start" target="pet" />
      <LadderRow word="pet" kind="hit" target="pet" />
    </>,
  );
  expect(looks("PIN")).toEqual(["start", "start", "start"]);
  expect(looks("PET")).toEqual(["hit", "hit", "hit"]);
});

test("wordKinds: start first, then steps, and the last is hit only when asked", () => {
  expect(wordKinds(["tin", "ten", "pen", "pet"], true)).toEqual(["start", "step", "step", "hit"]);
  expect(wordKinds(["tin", "ten"], false)).toEqual(["start", "step"]);
});
