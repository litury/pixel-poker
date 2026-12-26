import { createMemo, createSignal, Show } from "solid-js";
import { watch } from "@/client/reactivity";
import { useText } from "@/components/locale";
import { NEXT_HAND_MS, QUICK_HAND_MS } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { SeatAvatar } from "../board";

export function MoveFace(_props: { id: string }) {
  const room = () => useGame(state => state.room);
  const slot = () => room()?.seats.findIndex(seat => seat?.seatId === _props.id)
    ?? useGame(state => state.seats.findIndex(seat => seat.id === _props.id));
  const seat = () => room()?.seats[slot()];
  const personality = () => room() ? seat()?.personality : useGame(state => state.seats[slot()]?.personality);
  return <span class="move-face" aria-hidden>
    <Show when={slot() >= 0} fallback="♠">
      <SeatAvatar slot={slot()} personality={personality()} mine={useGame(state => state.heroId) === _props.id} profile={seat()?.profile} />
    </Show>
  </span>;
}

export function TableStatus(_props: {
  actor?: string;
  name?: string;
  deal?: boolean;
  deadline?: number | null;
}) {
  const text = useText();
  const skew = createMemo(() => useGame(state => state.clockSkew));
  const room = () => useGame(state => state.room);
  const duration = () => _props.deal ? room()?.quick ? QUICK_HAND_MS : NEXT_HAND_MS : (room()?.turnSeconds ?? 0) * 1000;
  const [left, update] = createSignal(0);
  const remaining = () => duration() && _props.deadline ? Math.min(1, left() / duration()) : 1;
  const sand = createMemo(() => Math.floor((1 - remaining()) * 11) * 100 / 11 + "%");
  const humans = () => room()?.seats.filter(seat => seat && !seat.isBot && !seat.away && !seat.leaving).length ?? 0;
  const shared = () => humans() > 1 || room()?.joining;
  const confirmed = () => room()?.readyIds?.includes(useGame(state => state.heroId));
  const showButton = () => _props.deal && !!_props.deadline && !!room()?.mySeatId;
  const action = () => shared() ? text.en ? "Ready" : "Готов" : text.en ? "Deal" : "Раздать";
  watch(() => [_props.deadline, skew()], () => {
    const deadline = _props.deadline;
    if (!deadline) return;
    const tick = () => update(Math.max(0, deadline - Date.now() - skew()));
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  });
  const seconds = () => _props.deal ? Math.max(1, Math.round(left() / 1000)) : Math.ceil(left() / 1000);
  const title = () => _props.deal
    ? !_props.deadline ? text.en ? "Waiting for players" : "Ждём игроков"
      : !left() ? text.en ? "Dealing…" : "Раздаём…"
      : room()?.joining && confirmed() ? text.en ? "Player joining" : "Игрок подключается"
      : text.en ? "Next hand" : "Новая раздача"
    : _props.name ? text.t("Ходит") + " " + _props.name : text.en ? "Waiting…" : "Ожидаем…";
  return <div classList={{ "deal-panel": showButton(), "turn-panel": !showButton() }}>
    <div class="table-status" classList={{ dealing: _props.deal }}>
      <Show when={_props.actor}>{id => <MoveFace id={id()} />}</Show>
      <i aria-hidden class={_props.deal ? left() <= 950 ? "deal-strip" : "deck-strip" : "sand-strip"}
        style={{"background-position-x": _props.deal ? undefined : sand()}} />
      <div>
        <div><strong>{title()}</strong>
          <Show when={_props.deadline && left() > 0}>
            <b role="timer">{seconds()}{text.en ? "s" : " с"}</b>
          </Show>
        </div>
        <Show when={_props.deadline && duration() > 0}>
          <div class="time-rail" aria-hidden><div style={{transform: "scaleX(" + remaining() + ")"}} /></div>
        </Show>
      </div>
    </div>
    <Show when={showButton()}>
      <button class="key deal-now" classList={{gold: !confirmed(), mint: !!confirmed()}}
        disabled={!room()?.canDeal || !!confirmed() || !left()}
        onClick={() => useGame.getState().dealNow(room()?.game?.handNumber ?? 0)}>
        <Show when={confirmed()}><i aria-hidden class="ready-strip" /></Show>
        <strong aria-live="polite">{confirmed() ? (text.en ? "Ready" : "Готов") + (humans() > 1 ? " " + room()?.readyIds?.length + "/" + humans() : "") : action()}</strong>
      </button>
    </Show>
  </div>;
}
