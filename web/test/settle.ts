import { act } from "@testing-library/react";

/**
 * Let mocked promises settle and React commit (effects included), one `act` turn at a time, until `done()`.
 * Unlike `waitFor`, there is no wall-clock timeout, so a slow machine can't fail a test that would pass:
 * it counts turns, not milliseconds. The caller still asserts afterwards, so a real bug still fails.
 */
export async function settle(done: () => boolean, turns = 50): Promise<void> {
  for (let i = 0; i < turns && !done(); i++) {
    await act(async () => {});
  }
}
