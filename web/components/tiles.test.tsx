import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Tile } from "@/components/tiles";

describe("Tile", () => {
  it("shows the letter uppercase and marks scored looks with data-mark", () => {
    render(<Tile letter="a" look="hit" data-testid="t" />);
    const t = screen.getByTestId("t");
    expect(t).toHaveTextContent("A");
    expect(t).toHaveAttribute("data-mark", "hit");
    expect(t).not.toHaveAttribute("data-state");
    expect(t.className).toContain("bg-hit");
  });

  it.each(["typed", "empty", "start", "error"] as const)("sets data-state for %s", (look) => {
    render(<Tile look={look} data-testid="t" />);
    expect(screen.getByTestId("t")).toHaveAttribute("data-state", look);
    expect(screen.getByTestId("t")).not.toHaveAttribute("data-mark");
  });

  it("uses lg by default and sm on request, and passes extras through", () => {
    const { rerender } = render(<Tile look="empty" data-testid="t" role="gridcell" className="x" />);
    expect(screen.getByTestId("t").className).toContain("size-11");
    expect(screen.getByTestId("t").className).toContain("x");
    expect(screen.getByRole("gridcell")).toBeInTheDocument();
    rerender(<Tile look="empty" size="sm" data-testid="t" />);
    expect(screen.getByTestId("t").className).toContain("size-7");
  });

  it("draws the ladder's start word like a placed word, not with the bold typing border", () => {
    render(<Tile letter="c" look="start" data-testid="t" />);
    const cls = screen.getByTestId("t").className;
    expect(cls).toContain("border-miss-line");
    expect(cls).not.toContain("border-ink");
  });

  it("styles the error look", () => {
    render(<Tile letter="z" look="error" data-testid="t" />);
    expect(screen.getByTestId("t").className).toContain("text-error");
  });
});
