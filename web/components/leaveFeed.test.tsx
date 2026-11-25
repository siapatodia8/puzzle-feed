import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import CardFrame from "@/components/CardFrame";
import Sidebar from "@/components/Sidebar";
import * as api from "@/lib/api";
import { flushLeave, resetLeaves } from "@/lib/activeCard";
import { makeView } from "@/test/fixtures/cards";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  games: vi.fn().mockResolvedValue([]),
  lives: vi.fn().mockResolvedValue({ max: 3, used: 0, left: 3 }),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
  unlike: vi.fn(),
  undoShowLess: vi.fn(),
  passCard: vi.fn(),
}));
const nav = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path }));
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

let now = 0;
const advance = (ms: number) => {
  now += ms;
  vi.setSystemTime(now);
};

beforeEach(() => {
  resetLeaves();
  nav.path = "/";
  vi.useFakeTimers({ toFake: ["Date"] });
  now = 100_000;
  vi.setSystemTime(now);
  vi.mocked(api.passCard).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.endCard).mockReset().mockResolvedValue({
    signal: null,
    level_before: 3,
    level_after: 3,
    reveal: { answer: "crane" },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function feedWithSidebar() {
  return render(
    <>
      <Sidebar />
      <CardFrame view={makeView()} active />
    </>,
  );
}

test("clicking Games while a seen card is active passes it once and sends no end", async () => {
  feedWithSidebar();
  advance(2000);
  await userEvent.click(screen.getByRole("link", { name: /Games/ }));
  await userEvent.click(screen.getByRole("link", { name: /Stats/ }));
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.passCard).toHaveBeenCalledWith(1, { started: false, elapsed_ms: 2000 });
  expect(api.endCard).not.toHaveBeenCalled();
});

test("leaving the feed within 1.5s of a card sends nothing", async () => {
  feedWithSidebar();
  advance(1000);
  await userEvent.click(screen.getByRole("link", { name: /Games/ }));
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test.each([
  ["cmd", { metaKey: true }],
  ["ctrl", { ctrlKey: true }],
  ["shift", { shiftKey: true }],
  ["alt", { altKey: true }],
  ["middle button", { button: 1 }],
])("a %s click on Games (new tab or window) sends nothing", (_name, init) => {
  feedWithSidebar();
  advance(2000);
  fireEvent.click(screen.getByRole("link", { name: /Games/ }), init);
  expect(api.passCard).not.toHaveBeenCalled();
});

test("a click something else already handled sends nothing", () => {
  feedWithSidebar();
  advance(2000);
  const link = screen.getByRole("link", { name: /Games/ });
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  event.preventDefault();
  fireEvent(link, event);
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("leaving / with back or forward passes the card once", () => {
  const { rerender } = feedWithSidebar();
  advance(2000);
  nav.path = "/games";
  rerender(
    <>
      <Sidebar />
      <CardFrame view={makeView()} active />
    </>,
  );
  nav.path = "/stats";
  rerender(<Sidebar />);
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).not.toHaveBeenCalled();
});

test("back/forward still passes the card when the feed has already unmounted", () => {
  const { rerender } = feedWithSidebar();
  advance(2000);
  // Next swaps the page and updates the sidebar in one commit, so the card unmounts first.
  nav.path = "/games";
  rerender(<Sidebar />);
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).not.toHaveBeenCalled();
});

test("back/forward between two feed pages passes the card too", () => {
  const { rerender } = feedWithSidebar();
  advance(2000);
  nav.path = "/games/word_guess";
  rerender(<Sidebar />);
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).not.toHaveBeenCalled();
});

test("clicking For you while on the feed ends nothing", async () => {
  feedWithSidebar();
  advance(2000);
  await userEvent.click(screen.getByRole("link", { name: /For you/ }));
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("an already-ended card sends nothing when the feed is left", async () => {
  render(<CardFrame view={makeView()} active />);
  advance(2000);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  act(() => flushLeave());
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up" }));
  expect(api.passCard).not.toHaveBeenCalled();
});

test("a card served already ended sends nothing", () => {
  render(<CardFrame view={makeView({ ended: true })} active />);
  advance(2000);
  act(() => flushLeave());
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("a card that was never active is not ended", () => {
  render(<CardFrame view={makeView()} active={false} />);
  advance(2000);
  act(() => flushLeave());
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});
