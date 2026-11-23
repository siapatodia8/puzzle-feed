import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import Sidebar from "@/components/Sidebar";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

test("links to the three tabs", () => {
  render(<Sidebar />);
  expect(screen.getByRole("link", { name: /For you/ })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: /Games/ })).toHaveAttribute("href", "/games");
  expect(screen.getByRole("link", { name: /Stats/ })).toHaveAttribute("href", "/stats");
});

test("marks the current tab", () => {
  render(<Sidebar />);
  expect(screen.getByRole("link", { name: /For you/ })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: /Games/ })).not.toHaveAttribute("aria-current");
});

test("shows the Nybblets wordmark", () => {
  render(<Sidebar />);
  expect(screen.getByText("Nybblets")).toBeInTheDocument();
});
