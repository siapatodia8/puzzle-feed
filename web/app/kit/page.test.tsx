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
  });
});
