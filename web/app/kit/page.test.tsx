import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import KitPage from "@/app/kit/page";

describe("/kit", () => {
  it("renders the shared pieces", () => {
    render(<KitPage />);
    expect(screen.getByRole("heading", { name: "Tiles" })).toBeInTheDocument();
    expect(screen.getByText("No undos left")).toBeInTheDocument();
    expect(screen.getByText("Not a word")).toBeInTheDocument();
  });
});
