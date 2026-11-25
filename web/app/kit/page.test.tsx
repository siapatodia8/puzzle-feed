import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import KitPage from "@/app/kit/page";

describe("/kit", () => {
  it("renders the shared pieces", () => {
    const { container } = render(<KitPage />);
    expect(container.firstElementChild?.className).toContain("overflow-y-auto");
    expect(screen.getByRole("heading", { name: "Tiles" })).toBeInTheDocument();
    expect(screen.queryByText("No undos left")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sidebar lives" })).toBeInTheDocument();
    for (const left of [3, 1, 0]) {
      expect(screen.getByRole("img", { name: `${left} of 3 lives left · resets at midnight` })).toBeInTheDocument();
    }
    expect(screen.getByText("Back tomorrow")).toBeInTheDocument();
    expect(screen.getByText("1 life left")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).not.toHaveAttribute("aria-disabled");
    expect(screen.getByRole("button", { name: "Hint" })).toHaveAttribute("title", "Select a cell first");
    expect(screen.getByRole("button", { name: "+1 guess" })).toHaveAttribute("title", "No lives left today");
    expect(screen.getByText("Not a word")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Games tab tiles" })).toBeInTheDocument();
    expect(screen.getByText("4-day streak")).toBeInTheDocument();
    expect(screen.getByText("No streak — solve today to start one")).toBeInTheDocument();
    expect(screen.getByText("Solve one to start a streak")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Activity calendar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Full year" })).toBeInTheDocument();
  });
});
