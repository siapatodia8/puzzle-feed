import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import LivesHearts from "@/components/LivesHearts";

const hearts = () => [...document.querySelectorAll("[data-heart]")].map((h) => (h as HTMLElement).dataset.heart);

test("shows three hearts: used ones broken, unused ones filled", () => {
  render(<LivesHearts left={2} max={3} />);
  expect(hearts()).toEqual(["unused", "unused", "used"]);
});

test("at zero all three are broken", () => {
  render(<LivesHearts left={0} max={3} />);
  expect(hearts()).toEqual(["used", "used", "used"]);
});

test("is named with the count and when it resets", () => {
  render(<LivesHearts left={1} max={3} />);
  const img = screen.getByRole("img", { name: "1 of 3 lives left · resets at midnight" });
  expect(img).toHaveAttribute("title", "1 of 3 lives left · resets at midnight");
  expect(screen.queryByText("Lives")).not.toBeInTheDocument();
});

test("says the count in words next to the hearts", () => {
  const { rerender } = render(<LivesHearts left={2} max={3} />);
  expect(screen.getByText("2 lives left")).toBeInTheDocument();
  rerender(<LivesHearts left={1} max={3} />);
  expect(screen.getByText("1 life left")).toBeInTheDocument();
  rerender(<LivesHearts left={0} max={3} />);
  expect(screen.getByText("Back tomorrow")).toBeInTheDocument();
});
