import { afterEach, expect, it, vi } from "vitest";
import { newHand } from "@/lib/game";
import { createOpponentReads } from "./opponentReads";

afterEach(() => { vi.unstubAllGlobals(); });

it("ignores an old hand even if the request completes after cancellation", async () => {
  const game = newHand(["hero", "bot"].map(_id => ({
    id: _id, name: _id, stack: 200, isHuman: _id === "hero"
  })), 0);
  const write = vi.fn();
  const reads = createOpponentReads(() => ({
    game, stats: {}, reads: {}, jev: { available: true }
  }), write);
  const request = vi.fn(async (_url: string, _options: RequestInit) => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);
  reads.requestRead("bot");
  reads.clear();
  expect(request.mock.calls[0][1].signal?.aborted).toBe(true);
  reads.requestRead("bot");
  await reads.waitAsync();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith("bot", reads.baseRead("bot", game));
});
