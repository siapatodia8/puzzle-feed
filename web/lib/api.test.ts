import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { endCard, gamePuzzle, games, lives, like, move, nextCards, passCard, stats, undoShowLess, unlike } from "@/lib/api";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 23, 12, 0, 0));
  fetchMock.mockImplementation(async () => new Response(JSON.stringify([]), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

test("nextCards asks the feed for a count on the local date", async () => {
  await nextCards(3);
  expect(fetchMock).toHaveBeenCalledWith("/api/feed/next?count=3&local_date=2026-11-23", undefined);
});

test("posts add local_date to the body", async () => {
  await move(7, { guess: "crane" });
  await endCard(7, { reason: "gave_up", started: true, elapsed_ms: 12 });
  await like(7);
  const bodies = fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)]);
  expect(bodies).toEqual([
    ["/api/cards/7/move", { move: { guess: "crane" }, local_date: "2026-11-23" }],
    ["/api/cards/7/end", { reason: "gave_up", started: true, elapsed_ms: 12, local_date: "2026-11-23" }],
    ["/api/cards/7/like", { local_date: "2026-11-23" }],
  ]);
});

test("endCard survives the page closing (keepalive)", async () => {
  await endCard(7, { reason: "gave_up", started: false, elapsed_ms: 0 });
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: true });
});

test("passCard posts the pass with a local date and survives the page closing (keepalive)", async () => {
  await passCard(7, { started: false, elapsed_ms: 0 });
  expect(fetchMock.mock.calls[0][0]).toBe("/api/cards/7/pass");
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", keepalive: true });
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ started: false, elapsed_ms: 0, local_date: "2026-11-23" });
});

test("a failed response throws", async () => {
  fetchMock.mockImplementation(async () => new Response("nope", { status: 500 }));
  await expect(nextCards(1)).rejects.toThrow();
});

test("undoing Like and Less sends DELETE with the local date", async () => {
  await unlike(7);
  await undoShowLess(7);
  const calls = fetchMock.mock.calls.map(([url, init]) => [url, init.method, JSON.parse(init.body)]);
  expect(calls).toEqual([
    ["/api/cards/7/like", "DELETE", { local_date: "2026-11-23" }],
    ["/api/cards/7/show-less", "DELETE", { local_date: "2026-11-23" }],
  ]);
});

test("stats asks for the totals on the local date", async () => {
  await stats();
  expect(fetchMock).toHaveBeenCalledWith("/api/stats?local_date=2026-11-23", undefined);
});

test("games lists the games on the local date", async () => {
  await games();
  expect(fetchMock).toHaveBeenCalledWith("/api/games?local_date=2026-11-23", undefined);
});

test("gamePuzzle asks for one puzzle of that game on the local date", async () => {
  await gamePuzzle("word_ladder");
  expect(fetchMock).toHaveBeenCalledWith("/api/games/word_ladder/puzzle?local_date=2026-11-23", undefined);
});

test("a life move sends life true; a normal move leaves it out", async () => {
  await move(7, {}, true);
  await move(7, { guess: "crane" });
  const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
  expect(bodies).toEqual([
    { move: {}, life: true, local_date: "2026-11-23" },
    { move: { guess: "crane" }, local_date: "2026-11-23" },
  ]);
});

test("lives asks for today's lives on the local date", async () => {
  await lives();
  expect(fetchMock).toHaveBeenCalledWith("/api/lives?local_date=2026-11-23", undefined);
});
