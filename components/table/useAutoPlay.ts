import { watch } from "@/client/reactivity";
import { createSignal, createMemo } from "solid-js";
import { useGame } from "@/store";
export const autoDelay = {
  next: 2100,
  decision: 1800
};
const BOT_MS = 700;
export function useAutoPlay(_connected: () => boolean, _blocked: () => boolean, _fast: () => boolean) {
  const model = {
    get game() {
      return game();
    },
    get room() {
      return room();
    },
    get advice() {
      return advice();
    },
    get hand() {
      return hand();
    },
    get step() {
      return step();
    },
    get over() {
      return over();
    }
  };
  const game = createMemo(() => useGame(state => state.game)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    room = createMemo(() => useGame(state => state.room)),
    kind = createMemo(() => useGame(state => state.kind)),
    setAutoPlay = createMemo(() => useGame(state => state.setAutoPlay)),
    advice = createMemo(() => useGame(state => state.advice)),
    mode = createMemo(() => useGame(state => state.mode)),
    coachOn = createMemo(() => useGame(state => state.coachOn)),
    suspended = createMemo(() => useGame(state => state.suspended)),
    manualPause = createMemo(() => useGame(state => state.manualPause)),
    botDelayMs = createMemo(() => useGame(state => state.botDelayMs));
  const [requested, changeAuto] = createSignal(false);
  const [interrupted, setInterrupted] = createSignal(false);
  watch(() => [interrupted(), _connected()], () => {
    if (!interrupted() || !_connected()) return;
    let timer: ReturnType<typeof setTimeout>;
    function dismiss() {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => setInterrupted(false), 3500);
    }
    document.addEventListener("visibilitychange", dismiss);
    dismiss();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", dismiss);
    };
  });
  function interrupt() {
    if (!requested()) return;
    changeAuto(false);
    setInterrupted(true);
    if (_connected()) setAutoPlay()(false);
  }
  function setAuto(_on: boolean) {
    setInterrupted(false);
    if (model.room) setAutoPlay()(_on);
    changeAuto(_on);
  }
  const seat = () => model.room?.seats.find(entry => entry?.seatId === heroId());
  watch(() => [_connected(), seat()?.away], () => {
    if (!_connected() || seat()?.away) interrupt();
  });
  const confirmed = () => seat()?.auto && !seat()?.away;
  const enabled = () => requested() && _connected() && (model.room ? coachOn() && !!confirmed() : mode() === "coach");
  const online = () => kind() === "room";
  watch(() => [requested(), online(), setAutoPlay()], () => {
    if (!requested() || !online()) return;
    const stop = () => { if (document.hidden) interrupt(); };
    window.addEventListener("pixel-pause", interrupt);
    document.addEventListener("visibilitychange", stop);
    stop();
    return () => {
      window.removeEventListener("pixel-pause", interrupt);
      document.removeEventListener("visibilitychange", stop);
    };
  });
  const hand = () => model.game?.handNumber;
  const step = () => model.game?.history.length;
  const over = () => model.game?.handOver;
  const mine = () => model.game?.players[model.game.toAct]?.id === heroId();
  const canDeal=()=>!!model.room?.canDeal && !model.room.readyIds?.includes(heroId());
  watch(() => [enabled(), suspended(), manualPause(), _blocked(), _fast(), model.hand, model.step, model.over, kind(), mine(), model.advice, botDelayMs(), heroId(), setAutoPlay(),canDeal()], () => {
    if (!enabled() || suspended() || manualPause() || _blocked() || !model.hand) return;
    const solo = kind() === "solo";
    if (model.over ? !solo && !canDeal() : mine() ? !model.advice || model.advice.step !== model.step : !solo || botDelayMs() !== 0) return;
    const timer = setTimeout(() => {
      const state = useGame.getState();
      const current = state.game;
      if (!enabled() || _blocked() || !current || state.kind !== kind() || current.handNumber !== model.hand || current.history.length !== model.step || state.suspended || state.manualPause || state.heroId !== heroId()) return;
      if (!solo && !state.room?.seats.some(seat => seat?.seatId === heroId() && seat.auto && seat.coached)) return;
      if (document.hidden || document.querySelector("dialog[open]")) {
        changeAuto(false);
        if (!solo) setAutoPlay()(false);
        return;
      }
      if (current.handOver) {
        if (solo) state.startHand();
        else state.dealNow(current.handNumber);
      } else if (current.players[current.toAct]?.id !== heroId() && solo) state.nextBot();else if (model.advice && state.advice === model.advice && current.players[current.toAct]?.id === heroId()) {
        const best = model.advice.menu.find(option => option.id === model.advice?.decision.choice);
        if (best) state.humanAct(best.action, best.id, true);else {
          changeAuto(false);
          if (!solo) setAutoPlay()(false);
        }
      }
    }, (model.over ? autoDelay.next : mine() ? autoDelay.decision : BOT_MS) / (_fast() ? 2 : 1));
    return () => clearTimeout(timer);
  });
  return {
    get interrupted() {
      return interrupted();
    },
    get enabled() {
      return enabled();
    },
    setAuto
  };
}
