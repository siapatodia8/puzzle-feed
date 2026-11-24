import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import HowToCard from "@/components/HowToCard";
import { GAME_INFO } from "@/lib/gameInfo";

test("the rules and body sit inside a ScrollBox so the wheel can scroll them", () => {
  render(<HowToCard info={GAME_INFO.word_guess!} pastel="bg-wg" open onClose={() => {}} closeRef={null} />);
  const box = screen.getByTestId("how-to-scroll");
  expect(box).toHaveClass("overflow-y-auto", "min-h-0");
  expect(box).toHaveTextContent(GAME_INFO.word_guess!.rules);
});
