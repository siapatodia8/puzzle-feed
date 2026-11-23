import { expect, test } from "vitest";

import { answer } from "@/lib/smoke-helper";

test("tooling works, including the @ alias", () => {
  expect(answer() + 1).toBe(2);
});
