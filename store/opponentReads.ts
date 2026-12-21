import { actionLines, cardsStr, heuristicRead, shrinkStyle } from "@/lib/coach/analysis";
import { positionName, pot, type GameState } from "@/lib/game";
import { emptyStats, type ReadRequest, type ReadResponse, type SessionStats } from "@/lib/jev/types";

interface ReadState {
  game: GameState | null;
  stats: Record<string, SessionStats>;
  reads: Record<string, ReadResponse>;
  jev: { available: boolean };
}

export function createOpponentReads(_get: () => ReadState, _save: (_id: string, _read: ReadResponse) => void) {
  const pending = new Map<string, { controller: AbortController; task: Promise<void> }>();

  function baseRead(_id: string, _game: GameState): ReadResponse {
    const state = _get();
    const local = heuristicRead(state.stats[_id] ?? emptyStats(), _game, _id);
    const previous = state.reads[_id];
    if (previous?.source !== "jev") return local;
    return { ...local, aggression: previous.aggression, looseness: previous.looseness, source: "jev" };
  }

  function requestRead(_id: string) {
    const { game, jev } = _get();
    if (!game) return;
    const seatIdx = game.players.findIndex(_player => _player.id === _id);
    if (seatIdx < 0) return;
    pending.get(_id)?.controller.abort();
    pending.delete(_id);
    const fallback = baseRead(_id, game);
    if (!jev.available) return _save(_id, fallback);

    const player = game.players[seatIdx];
    const stats = _get().stats[_id] ?? emptyStats();
    const last = game.history.findLast(_move => _move.playerId === _id);
    const body: ReadRequest = {
      opponent: {
        name: player.name,
        position: positionName(game, seatIdx),
        stack: player.stack,
        stats: {
          hands_observed: stats.hands,
          vpip_pct: stats.hands ? Math.round((100 * stats.vpipHands) / stats.hands) : 0,
          pfr_pct: stats.hands ? Math.round((100 * stats.pfrHands) / stats.hands) : 0,
          aggression_factor: stats.passive ? Math.round((10 * stats.aggressive) / stats.passive) / 10 : null,
          fold_pct: Math.round((100 * stats.folds) / Math.max(1, stats.aggressive + stats.passive + stats.checks + stats.folds)),
          recent_showdowns: stats.showdowns.slice(-4),
        },
      },
      street: game.street,
      board: cardsStr(game.board),
      pot: pot(game),
      thisHand: actionLines(game),
      lastWasAggressive: !!last && ["bet", "raise", "allin"].includes(last.type),
    };

    const controller = new AbortController();
    const task = fetch("/api/read-opponent", {
      method: "POST",
      body: JSON.stringify(body),
      signal: controller.signal
    }).then(async _response => {
      if (!_response.ok) return fallback;
      return shrinkStyle(await _response.json() as ReadResponse, stats.hands);
    }).catch(() => fallback).then(_read => {
      if (pending.get(_id)?.controller !== controller) return;
      pending.delete(_id);
      _save(_id, _read);
    });
    pending.set(_id, { controller, task });
  }

  async function waitAsync() {
    if (!pending.size) return;
    await Promise.race([
      Promise.allSettled(Array.from(pending.values(), _entry => _entry.task)),
      new Promise(_resolve => setTimeout(_resolve, 350))
    ]);
  }

  function clear() {
    for (const entry of pending.values()) entry.controller.abort();
    pending.clear();
  }

  return { baseRead, requestRead, waitAsync, clear };
}
