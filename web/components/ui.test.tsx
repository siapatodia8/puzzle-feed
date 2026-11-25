import { Heart } from "lucide-react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RoundButton, StatusLine } from "@/components/ui";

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

describe("RoundButton", () => {
  it("explains why it is disabled with a tooltip", () => {
    render(<RoundButton icon={Heart} label="Undo" disabled hint="No lives left today" onClick={() => {}} />);
    const b = screen.getByRole("button", { name: "Undo" });
    expect(b).toHaveAttribute("aria-disabled", "true");
    expect(b).toHaveAttribute("title", "No lives left today");
    expect(b).toHaveAccessibleDescription("No lives left today");
  });
});
