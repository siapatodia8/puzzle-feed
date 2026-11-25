import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import * as api from "@/lib/api";
import { reloadLives, resetLives, setLivesLeft, useLives } from "@/lib/lives";

vi.mock("@/lib/api", () => ({ lives: vi.fn() }));

beforeEach(() => {
  resetLives();
  vi.mocked(api.lives).mockReset().mockResolvedValue({ max: 3, used: 1, left: 2 });
});

test("is unknown until loaded", () => {
  const { result } = renderHook(() => useLives());
  expect(result.current).toBeNull();
});

test("reloadLives loads today's lives from GET /lives", async () => {
  const { result } = renderHook(() => useLives());
  await act(async () => reloadLives());
  expect(result.current).toEqual({ max: 3, left: 2 });
});

test("a move's lives_left updates every reader and keeps max", async () => {
  const { result } = renderHook(() => useLives());
  await act(async () => reloadLives());
  act(() => setLivesLeft(0));
  expect(result.current).toEqual({ max: 3, left: 0 });
});

test("a move's lives_left before any load assumes the max of 3", () => {
  const { result } = renderHook(() => useLives());
  act(() => setLivesLeft(1));
  expect(result.current).toEqual({ max: 3, left: 1 });
});

test("keeps the last numbers when a reload fails", async () => {
  const { result } = renderHook(() => useLives());
  await act(async () => reloadLives());
  vi.mocked(api.lives).mockRejectedValue(new Error("down"));
  await act(async () => reloadLives());
  expect(result.current).toEqual({ max: 3, left: 2 });
});

test("a move's lives_left beats a GET that started before it", async () => {
  const { result } = renderHook(() => useLives());
  let release!: (v: { max: number; used: number; left: number }) => void;
  vi.mocked(api.lives).mockReturnValue(new Promise((r) => (release = r)));
  let pending!: Promise<void>;
  act(() => {
    pending = reloadLives();
  });
  act(() => setLivesLeft(1));
  await act(async () => {
    release({ max: 3, used: 0, left: 3 });
    await pending;
  });
  expect(result.current).toEqual({ max: 3, left: 1 });
});
