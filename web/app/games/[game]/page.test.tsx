import { expect, test, vi } from "vitest";

import GamePage, { generateMetadata } from "./page";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/components/GameFeed", () => ({ default: ({ game }: { game: string }) => `feed:${game}` }));

test("a known game renders its one-game feed", async () => {
  const el = await GamePage({ params: Promise.resolve({ game: "mini_sudoku" }) });
  expect(el.props).toMatchObject({ game: "mini_sudoku" });
});

test("an unknown game id is a 404", async () => {
  await expect(GamePage({ params: Promise.resolve({ game: "chess" }) })).rejects.toThrow("NEXT_NOT_FOUND");
});

test("the page title is the game's name", async () => {
  expect(await generateMetadata({ params: Promise.resolve({ game: "word_ladder" }) })).toEqual({ title: "Word ladder" });
});
