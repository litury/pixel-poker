import { expect, it, vi } from "vitest";
import { roomDirectory } from "./roomDirectory";
import type { Database } from "./database";

it("изолирует сбой одной комнаты и загружает её заново", async () => {
  vi.useFakeTimers();
  const loadAsync = vi.fn(async () => undefined);
  const disconnect = vi.fn();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const directory = roomDirectory(new Map(), { loadAsync,clearWaitingAsync:async()=>{} } as unknown as Database, disconnect);
  try {
    const first = directory.quickTable("first", false)!;
    const second = directory.quickTable("second", true)!;
    first.enqueue(async () => { throw new Error("write"); });
    const move = vi.fn(async () => {});
    second.enqueue(move);
    await Promise.all([first.ready(), second.ready()]);
    expect(disconnect).toHaveBeenCalledWith(first);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalledOnce();
    expect(directory.quickTable("first", true)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(loadAsync).toHaveBeenCalledTimes(3);
    const restored = directory.quickTable("first", false);
    expect(restored).toBeDefined();
    expect(restored).not.toBe(first);
    expect(restored?.hasPlace("first")).toBe(true);
  } finally {
    directory.stopRecovery();
    log.mockRestore();
    vi.useRealTimers();
  }
});
