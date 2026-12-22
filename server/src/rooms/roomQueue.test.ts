import { afterEach, expect, it, vi } from "vitest";
import { RoomQueue } from "./roomQueue";

afterEach(() => { vi.useRealTimers(); });

it("после сбоя записи не выполняет принятые ходы и не освобождает чужую комнату", async () => {
  const lifecycle = { alarmAsync: vi.fn(), onIdle: vi.fn(), onFailure: vi.fn() };
  const queue = new RoomQueue(lifecycle);
  const move = vi.fn(async () => {});
  queue.enqueue(async () => { throw new Error("write"); });
  queue.enqueue(move);
  await queue.ready();
  queue.enqueue(move);
  await queue.shutdownAsync();
  expect(move).not.toHaveBeenCalled();
  expect(lifecycle.onFailure).toHaveBeenCalledOnce();
  expect(lifecycle.onIdle).not.toHaveBeenCalled();
});

it("processes a missed deadline before queued actions and releases only once", async () => {
  vi.useFakeTimers();
  const events: string[] = [];
  const queue = new RoomQueue({
    async alarmAsync() {
      events.push("timeout");
      queue.schedule(null);
    },
    onIdle() { events.push("idle"); },
    onFailure(_error) { throw _error; }
  });
  queue.schedule(Date.now() - 1);
  queue.enqueue(async () => { events.push("first"); });
  queue.enqueue(async () => { events.push("second"); });
  await queue.ready();
  await vi.advanceTimersByTimeAsync(10);
  expect(events).toEqual(["timeout", "first", "second", "idle"]);
});

it("drains accepted work and cancels alarms on shutdown", async () => {
  vi.useFakeTimers();
  const alarmAsync = vi.fn(async () => {});
  const action = vi.fn(async () => {});
  const queue = new RoomQueue({ alarmAsync, onIdle: vi.fn(), onFailure: vi.fn() });
  queue.schedule(Date.now() + 100);
  queue.enqueue(action);
  await queue.shutdownAsync();
  queue.enqueue(action);
  await vi.advanceTimersByTimeAsync(200);
  expect(action).toHaveBeenCalledTimes(1);
  expect(alarmAsync).not.toHaveBeenCalled();
});
