import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import KitPage from "@/app/kit/page";

describe("/kit", () => {
  it("renders the shared pieces", () => {
    const { container } = render(<KitPage />);
    expect(container.firstElementChild?.className).toContain("overflow-y-auto");
    expect(screen.getByRole("heading", { name: "Tiles" })).toBeInTheDocument();
    expect(screen.getByText("No undos left")).toBeInTheDocument();
    expect(screen.getByText("Not a word")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Games tab tiles" })).toBeInTheDocument();
    expect(screen.getByText("4-day streak")).toBeInTheDocument();
    expect(screen.getByText("No streak — solve today to start one")).toBeInTheDocument();
    expect(screen.getByText("Solve one to start a streak")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Activity calendar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Full year" })).toBeInTheDocument();
  });
});
