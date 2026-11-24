import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { WordLadderResult as Section, wordLadderResult } from "@/components/games/WordLadderResult";

const { badge, tally, reveal } = wordLadderResult;
const progress = (n: number) => ({ path: Array.from({ length: n + 1 }, () => "cold") });

test("tally counts steps from the path", () => {
  expect(tally(progress(1))).toBe("1 step");
  expect(tally(progress(4))).toBe("4 steps");
});

test("badge: par, under par and over par", () => {
  const puzzle = { par: 4 };
  expect(badge!(puzzle, progress(4))).toEqual({ text: "Par!", tone: "hit" });
  expect(badge!(puzzle, progress(3))).toEqual({ text: "1 under par", tone: "hit" });
  expect(badge!(puzzle, progress(2))).toEqual({ text: "2 under par", tone: "hit" });
  expect(badge!(puzzle, progress(6))).toEqual({ text: "+2", tone: "plain" });
});

test("a game with a Section has no reveal block, and says Out of steps for a fail", () => {
  expect(reveal({ path: ["a"] })).toBeNull();
  expect(wordLadderResult.failedLabel).toBe("Out of steps");
});

const looks = (el: HTMLElement) => [...el.querySelectorAll("[data-mark], [data-state]")].map(
  (t) => (t as HTMLElement).dataset.mark ?? (t as HTMLElement).dataset.state,
);

test("solved: only the shortest-path line", () => {
  const { container } = render(
    <Section reveal={{ path: ["cold", "cord", "card", "ward", "warm"], shortest_count: 3 }} progress={{}} solved />,
  );
  expect(container).toHaveTextContent("The shortest was 4 steps, and there were 3 ways.");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});

test("singulars: 1 step and 1 way", () => {
  const { container } = render(<Section reveal={{ path: ["cold", "cord"], shortest_count: 1 }} progress={{}} solved />);
  expect(container).toHaveTextContent("The shortest was 1 step, and there was 1 way.");
});

test("not solved, from the last word: how far away you were, with a mini ladder", () => {
  const { container } = render(
    <Section
      reveal={{
        path: ["cold", "cord", "card", "ward", "warm"],
        shortest_count: 2,
        from_last: { word: "cord", path: ["cord", "card", "ward", "warm"] },
      }}
      progress={{}}
      solved={false}
    />,
  );
  expect(container).toHaveTextContent("The shortest was 4 steps, and there were 2 ways.");
  expect(container).toHaveTextContent("From CORD you were 3 steps away:");
  const rows = within(screen.getByRole("list")).getAllByRole("listitem");
  expect(rows).toHaveLength(4);
  expect(looks(rows[0])).toEqual(["start", "start", "start", "start"]);
  // CARD toward WARM: A and R are in their spots (R was changed a step earlier).
  expect(looks(rows[1])).toEqual(["miss", "present", "present", "miss"]);
  expect(looks(rows[3])).toEqual(["hit", "hit", "hit", "hit"]);
});

test("from the last word, one step away says 1 step", () => {
  const { container } = render(
    <Section
      reveal={{ path: ["cold", "cord"], shortest_count: 1, from_last: { word: "card", path: ["card", "cord"] } }}
      progress={{}}
      solved={false}
    />,
  );
  expect(container).toHaveTextContent("From CARD you were 1 step away:");
});

test("a dead end says so and shows no ladder", () => {
  const { container } = render(
    <Section
      reveal={{ path: ["cold", "cord"], shortest_count: 1, from_last: { word: "zzzz", path: null } }}
      progress={{}}
      solved={false}
    />,
  );
  expect(container).toHaveTextContent("ZZZZ was a dead end: no path from there.");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});

test("never moved: the line ends with a colon and the shortest path shows", () => {
  const { container } = render(
    <Section reveal={{ path: ["cold", "cord", "card"], shortest_count: 2 }} progress={{}} solved={false} />,
  );
  expect(container).toHaveTextContent("The shortest was 2 steps, and there were 2 ways:");
  expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
});

test("a long from-last ladder sits in its own ScrollBox, starting at the top", () => {
  const path = ["cord", "card", "ward", "word", "wore", "wire", "wise", "wile"];
  // jsdom has no layout: give every element a scrollable height so a stray bottomKey would move scrollTop.
  const spy = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(400);
  render(
    <Section
      reveal={{ path: ["cold", "warm"], shortest_count: 1, from_last: { word: "cord", path } }}
      progress={{}}
      solved={false}
    />,
  );
  const list = screen.getByRole("list", { name: "Shortest path from CORD" });
  expect(within(list).getAllByRole("listitem")).toHaveLength(8);
  const box = list.parentElement as HTMLElement;
  expect(box).toHaveClass("overflow-y-auto");
  expect(box.scrollHeight).toBe(400);
  expect(box.scrollTop).toBe(0);
  spy.mockRestore();
});

test("the mini ladder marks a letter pink when it sits in the same spot in the target", () => {
  // Never moved: the panel draws the shortest ladder from the start.
  const reveal = { path: ["tin", "ten", "pen", "pet"], shortest_count: 1 };
  render(<Section reveal={reveal} progress={{ path: ["tin"] }} solved={false} />);
  const rows = screen.getAllByRole("listitem");
  const byWord = (w: string) => rows.find((r) => r.getAttribute("aria-label") === w)!;
  expect(looks(byWord("TIN"))).toEqual(["start", "start", "start"]);
  expect(looks(byWord("TEN"))).toEqual(["miss", "present", "miss"]);
  expect(looks(byWord("PEN"))).toEqual(["present", "present", "miss"]);
  expect(looks(byWord("PET"))).toEqual(["hit", "hit", "hit"]);
});
