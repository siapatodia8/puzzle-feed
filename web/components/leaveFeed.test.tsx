import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import CardFrame from "@/components/CardFrame";
import Sidebar from "@/components/Sidebar";
import * as api from "@/lib/api";
import { flushLeave } from "@/lib/activeCard";
import { makeView } from "@/test/fixtures/cards";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
// A plain anchor: these tests are about the click, not Next's client routing.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        rest.onClick?.(e);
        e.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

beforeEach(() => {
  vi.mocked(api.endCard).mockReset().mockResolvedValue({
    signal: null,
    level_before: 3,
    level_after: 3,
    reveal: { answer: "crane" },
  });
});

test("clicking Games while a card is active ends it once as moved_on", async () => {
  render(
    <>
      <Sidebar />
      <CardFrame view={makeView()} active />
    </>,
  );
  await userEvent.click(screen.getByRole("link", { name: /Games/ }));
  await userEvent.click(screen.getByRole("link", { name: /Stats/ }));
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "moved_on" }));
});

test("clicking For you while on the feed ends nothing", async () => {
  render(
    <>
      <Sidebar />
      <CardFrame view={makeView()} active />
    </>,
  );
  await userEvent.click(screen.getByRole("link", { name: /For you/ }));
  expect(api.endCard).not.toHaveBeenCalled();
});

test("an already-ended card sends nothing when the feed is left", async () => {
  render(<CardFrame view={makeView()} active />);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  act(() => flushLeave());
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up" }));
});

test("a card served already ended sends nothing", () => {
  render(<CardFrame view={makeView({ ended: true })} active />);
  act(() => flushLeave());
  expect(api.endCard).not.toHaveBeenCalled();
});

test("an inactive card is not the one that gets ended", () => {
  render(<CardFrame view={makeView()} active={false} />);
  act(() => flushLeave());
  expect(api.endCard).not.toHaveBeenCalled();
});
