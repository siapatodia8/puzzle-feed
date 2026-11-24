import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import ScrollBox from "@/components/ScrollBox";

/** Render a box inside a parent wheel listener (standing in for the feed) with a faked scroll geometry. */
function setup(top: number, client = 100, height = 300) {
  const parent = vi.fn();
  render(
    <div data-testid="parent" ref={(el) => el?.addEventListener("wheel", parent)}>
      <ScrollBox className="max-h-[100px]">
        <p>content</p>
      </ScrollBox>
    </div>,
  );
  const box = screen.getByText("content").parentElement as HTMLElement;
  Object.defineProperty(box, "scrollHeight", { configurable: true, value: height });
  Object.defineProperty(box, "clientHeight", { configurable: true, value: client });
  box.scrollTop = top;
  return { box, parent };
}

const wheel = (el: HTMLElement, deltaY: number) => {
  const e = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e;
};

test("scrolling down with room left stays inside the box", () => {
  const { box, parent } = setup(0);
  const e = wheel(box, 40);
  expect(parent).not.toHaveBeenCalled();
  expect(e.defaultPrevented).toBe(false);
});

test("scrolling up with room above stays inside the box", () => {
  const { box, parent } = setup(50);
  wheel(box, -40);
  expect(parent).not.toHaveBeenCalled();
});

test("at the bottom, scrolling down passes through to the feed", () => {
  const { box, parent } = setup(200);
  wheel(box, 40);
  expect(parent).toHaveBeenCalledTimes(1);
});

test("at the top, scrolling up passes through to the feed", () => {
  const { box, parent } = setup(0);
  wheel(box, -40);
  expect(parent).toHaveBeenCalledTimes(1);
});

test("a box that doesn't overflow always passes through", () => {
  const { box, parent } = setup(0, 100, 100);
  wheel(box, 40);
  expect(parent).toHaveBeenCalledTimes(1);
});

test("lets the feed have the wheel at the bottom even with a fractional scrollTop", () => {
  const { box, parent } = setup(199.5);
  wheel(box, 10);
  expect(parent).toHaveBeenCalledTimes(1);
});

test("at the top, a fractional scrollTop still passes the wheel up to the feed", () => {
  const { box, parent } = setup(0.5);
  wheel(box, -10);
  expect(parent).toHaveBeenCalledTimes(1);
});

describe("pinned to the bottom", () => {
  let fire: () => void;
  beforeEach(() => {
    class FakeRO {
      constructor(cb: () => void) {
        fire = cb;
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", FakeRO);
  });
  afterEach(() => vi.unstubAllGlobals());

  const mount = () => {
    render(
      <ScrollBox bottomKey={1}>
        <p>content</p>
      </ScrollBox>,
    );
    const box = screen.getByText("content").parentElement as HTMLElement;
    Object.defineProperty(box, "scrollHeight", { configurable: true, value: 300 });
    Object.defineProperty(box, "clientHeight", { configurable: true, value: 100 });
    return box;
  };

  test("a resize while at the bottom re-pins to the bottom", () => {
    const box = mount();
    box.scrollTop = 200;
    box.dispatchEvent(new Event("scroll"));
    Object.defineProperty(box, "scrollHeight", { configurable: true, value: 340 });
    fire();
    expect(box.scrollTop).toBe(340);
  });

  test("a resize after the user scrolled up leaves the position alone", () => {
    const box = mount();
    box.scrollTop = 50;
    box.dispatchEvent(new Event("scroll"));
    fire();
    expect(box.scrollTop).toBe(50);
  });
});
