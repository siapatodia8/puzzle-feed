import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LifePill, StatusLine } from "@/components/ui";

describe("StatusLine", () => {
  it("shows the hint muted when there is no error", () => {
    render(<StatusLine error={null}>Type a word</StatusLine>);
    const p = screen.getByText("Type a word");
    expect(p).toHaveAttribute("aria-live", "polite");
    expect(p.className).toContain("text-muted");
  });

  it("shows the error verbatim instead of the hint", () => {
    render(<StatusLine error="Not a word">Type a word</StatusLine>);
    expect(screen.queryByText("Type a word")).toBeNull();
    expect(screen.getByText("Not a word").className).toContain("text-error");
  });
});

describe("LifePill", () => {
  it("shows the count and calls onUse", () => {
    const onUse = vi.fn();
    render(<LifePill left={1} onUse={onUse} />);
    const b = screen.getByRole("button", { name: "1 undo left, undo last word" });
    expect(b).toHaveTextContent("1 undo left");
    expect(b).not.toHaveAttribute("aria-disabled");
    fireEvent.click(b);
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  it("pluralises", () => {
    render(<LifePill left={2} onUse={() => {}} />);
    expect(screen.getByRole("button")).toHaveTextContent("2 undos left");
  });

  it("is inert with none left", () => {
    const onUse = vi.fn();
    render(<LifePill left={0} onUse={onUse} />);
    const b = screen.getByRole("button");
    expect(b).toHaveTextContent("No undos left");
    expect(b).not.toHaveAttribute("aria-label");
    expect(b).toHaveAccessibleName("No undos left");
    expect(b).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(b);
    expect(onUse).not.toHaveBeenCalled();
  });

  it("is inert when disabled but still shows the count", () => {
    const onUse = vi.fn();
    render(<LifePill left={1} onUse={onUse} disabled />);
    const b = screen.getByRole("button");
    expect(b).toHaveTextContent("1 undo left");
    expect(b).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(b);
    expect(onUse).not.toHaveBeenCalled();
  });

  it("does not take focus on mouse down", () => {
    render(<LifePill left={1} onUse={() => {}} />);
    expect(fireEvent.mouseDown(screen.getByRole("button"))).toBe(false);
  });
});
