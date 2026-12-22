import { calculateAsync, cancelCalculation } from "@/lib/coach/workerClient";
import { heuristicRead } from "@/lib/coach/analysis";
import { emptyStats, type ReadResponse } from "@/lib/coach/types";
import type { Store } from "./game";

export function createAdvice(
  _get: () => Store,
  _set: (_patch: Partial<Store>) => void,
) {
  let revision = 0;
  let adviceFor = "";
  function cancel() {
    revision++;
    adviceFor = "";
    cancelCalculation();
  }

  const requestAdviceAsync = async () => {
    const g0 = _get().game;
    if (!g0 || g0.handOver) return;
    const generation = ++revision;
    const step = g0.history.length;
    const key = `${g0.handNumber}:${step}`;
    adviceFor = key;
    const stale = () => {
      const g = _get().game;
      return !g || g.handOver || generation !== revision || g.players[0]?.id!==g0.players[0]?.id || `${g.handNumber}:${g.history.length}` !== key;
    };
    const { heroId, stats } = _get();
    const heroSeat = g0.players.findIndex(player => player.id === heroId);
    if (heroSeat < 0) return;
    const reads: Record<string, ReadResponse> = {};
    for (const player of g0.players) {
      if (player.id !== heroId) reads[player.id] = heuristicRead(stats[player.id] ?? emptyStats(), g0, player.id);
    }
    const analysis = await calculateAsync(g0, heroSeat, reads);
    if(!analysis || stale()) return;
    _set({ advice: { step, ...analysis } });
  };

  return { requestAdviceAsync, cancel, get key() { return adviceFor; } };
}
