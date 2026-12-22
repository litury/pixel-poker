import { applyAction } from "@/lib/game";
import { botDecision, PROFILES } from "@/lib/game/bots";
import type { Store } from "./game";

export function createSoloTurns(
  _get: () => Store, _set: (_patch: Partial<Store>) => void,
  _finish: () => void, _adviseAsync: () => Promise<void>
) {
  let botTimer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(botTimer);
    botTimer = undefined;
  }

  const tick = () => {
    const { game } = _get();
    if (!game) return;
    if (game.handOver) return _finish();
    if(_get().suspended || _get().manualPause) return;
    const p = game.players[game.toAct];
    if (p.id === _get().heroId) void _adviseAsync();
    else {
      cancel();
      if(!_get().botDelayMs) return;
      const style = _get().seats.find(seat=>seat.id===p.id)?.personality;
      const tempo = style ? 1.25 - PROFILES[style].aggression * .65 : 1;
      const folded=game.players.find(player=>player.id===_get().heroId)?.folded;
      const delay=_get().botDelayMs*tempo;
      botTimer=setTimeout(botAct,folded?Math.min(delay,190):delay);
    }
  };

  const botAct = () => {
    const { game, seats } = _get();
    if (!game || game.handOver || _get().suspended || _get().manualPause || _get().kind!=="solo") return;
    const p = game.players[game.toAct];
    if (p.id === _get().heroId) return;
    const seat = seats.find((s) => s.id === p.id)!;
    const action = botDecision(game, PROFILES[seat.personality!]);
    const next = applyAction(game, action);
    _set({ game: next });
    tick();
  };


  function resume(_patch: Partial<Store>) {
    cancel();
    _set(_patch);
    const { game, heroId } = _get();
    if (game && !game.handOver && game.players[game.toAct]?.id !== heroId) tick();
  }

  return { tick, cancel, controls: {
    setTempo(_delay: number) {
      if (_get().kind !== "solo") return;
      resume({ botDelayMs: _delay });
      try { localStorage.setItem("pixel-tempo", String(_delay)); } catch {}
    },
    togglePause() {
      if (_get().kind === "solo") resume({ manualPause: !_get().manualPause });
    },
    pauseSolo(_value: boolean) {
      if (_get().kind === "solo" && _get().suspended !== _value) resume({ suspended: _value });
    },
    nextBot() {
      if (!_get().botDelayMs) botAct();
    }
  } };
}
