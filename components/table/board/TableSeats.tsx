import { usePortrait } from "@/components/platform/portrait";
import { untrack, For, useContext, createSignal, createMemo, Show, onCleanup } from "solid-js";
import type { RoomSeat } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { useText } from "@/components/locale";
import { Crown, PlayingCard } from "@/components/cards";
import { Counter } from "@/components/arcade/Counter";
import { SeatAvatar } from "./SeatAvatar";
import { Invite } from "@/components/sharing/Invite";
import { ChipStack, cashAt, describeMove, TableOptions, TurnMeter } from "../tools";
import { payout } from "@/lib/game";
const verbs = {
  sb: "МБ",
  bb: "ББ",
  fold: "Сброс",
  raise: "Рейз",
  bet: "Ставка",
  check: "Чек",
  call: "Колл",
  allin: "Олл-ин"
};
function FoldedPocket(_props: {
  cards: number[];
  online: boolean;
  net: number;
}) {
  const model = {
    get action() {
      return action();
    }
  };
  const [hidden, setHidden] = createSignal(untrack(() => _props.online));
  const action = () => hidden() ? "Показать сброшенные карты" : "Скрыть сброшенные карты";
  return <button type="button" class="pocket" title={model.action} onClick={() => setHidden(value => !value)}>
    <span class="fold-action">{model.action}</span>
    {<For each={_props.cards}>{card => <span class={"fold-card" + (hidden() ? " concealed" : "")}>
      <span aria-hidden={hidden() ? "true" : "false"}><PlayingCard card={card} /></span>
      <span aria-hidden="true"><PlayingCard /></span>
    </span>}</For>}
    <span class="pass-stamp">Пас{_props.net < 0 ? " −" + Math.abs(_props.net) : ""}</span>
  </button>;
}
function Offline(_props: { deadline?: number }) {
  const text = useText();
  const [now, update] = createSignal(Date.now());
  const timer = setInterval(() => update(Date.now()), 500);
  onCleanup(() => clearInterval(timer));
  const left = () => Math.ceil(((_props.deadline ?? 0) - now() - useGame(state => state.clockSkew)) / 1000);
  return <span class="seat-offline"><i aria-hidden="true" />{left() > 0 ? left() + (text.en ? "s" : "с") : text.en ? "Offline" : "Офлайн"}</span>;
}
export function SeatStatus(_props: { seat: RoomSeat }) {
  const text = useText();
  return <>{_props.seat.isBot ? text.en ? "Bot" : "Бот" : _props.seat.leaving ? text.en ? "Leaving" : "Выходит" :
    !_props.seat.connected ? <Offline deadline={_props.seat.reconnectUntil} /> :
    _props.seat.away ? text.t("Пауза") : text.en ? "Seated" : "За столом"}</>;
}
export const assistance = {
  bot: "Компьютерный соперник",
  auto: "Автопилот принимает решения",
  coach: "Тренер подсказывает, игрок решает сам"
};
export function Assistance(_props: {
  mode: keyof typeof assistance;
}) {
  return <svg class={"ai-mark ai-" + _props.mode} role="img" aria-label={assistance[_props.mode]} viewBox="0 0 16 16">
    <title>{assistance[_props.mode]}</title>
    <path fill="#14132d" d="M5 0h6v4h4v3h1v6h-2v3H2v-3H0V7h1V4h4z" />
    <path fill="currentColor" d="M7 1h2v4h5v8H2V5h5zM4 13h8v2H4z" />
    <path fill="#14132d" d={_props.mode === "auto" ? "M6 6h2v1h2v1h2v2h-2v1H8v1H6z" : _props.mode === "bot" ? "M4 7h3v3H4zm5 0h3v3H9z" : "M4 7h8v2H9v2H7V9H4z"} />
  </svg>;
}
type SeatProps = {
  animate: boolean;
  highlighted: number[];
  net: number;
  inspect: (id: string) => void;
  control: (id: string, human: boolean) => keyof typeof assistance | null;
};
export function TableSeats(_props: SeatProps) {
  const portrait = usePortrait();
  const model = {
    get game() {
      return game();
    },
    get room() {
      return room();
    },
    get hand() {
      return hand();
    },
    get stage() {
      return stage();
    },
    get over() {
      return over();
    },
    get results() {
      return results();
    },
    get event() {
      return event();
    },
    get actionKey() {
      return actionKey();
    }
  };
  const textState = useText();
  const contextState = useContext(TableOptions);
  const manualPause = createMemo(() => useGame(state => state.manualPause)),
    suspended = createMemo(() => useGame(state => state.suspended)),
    game = createMemo(() => useGame(state => state.game)),
    room = createMemo(() => useGame(state => state.room)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    seats = createMemo(() => useGame(state => state.seats));
  const hand = () => model.game?.handNumber;
  const stage = () => model.game?.street;
  const over = () => model.game?.handOver;
  const results = () => model.game?.results ?? [];
  const split = () => model.results[0]?.winners.length > 1;
  const event = () => model.game?.history.at(-1);
  const actionKey = () => model.hand + ":" + model.game?.history.length;
  const rotated = () => Math.max(0, model.room?.seats.findIndex(seat => seat?.seatId === heroId()) ?? 0);
  const vacancy = () => model.room?.mySeatId && !model.game && /^[A-Z0-9]{5}$/.test(model.room.code)
    ? model.room.seats.findIndex(seat => !seat) : -1;
  return Array.from({
    length: 6
  }, (_, place) => {
    const position = {
      get slot() {
        return slot();
      },
      get seat() {
        return seat();
      },
      get index() {
        return index();
      },
      get player() {
        return player();
      },
      get personality() {
        return personality();
      },
      get mine() {
        return mine();
      },
      get mode() {
        return mode();
      },
      get active() {
        return active();
      },
      get visible() {
        return visible();
      },
      get paid() {
        return paid();
      },
      get winner() {
        return winner();
      },
      get previous() {
        return previous();
      },
      get expired() {
        return expired();
      },
      get last() {
        return last();
      },
      get label() {
        return label();
      }
    };
    const slot = () => (place + rotated()) % 6;
    const seat = () => model.room?.seats[position.slot];
    const index = () => model.room ? model.game?.players.findIndex(player => player.id === position.seat?.seatId) ?? -1 : position.slot;
    const player = () => model.game?.players[position.index];
    const personality = () => model.room ? position.seat?.personality : seats()[position.index]?.personality;
    const mine = () => model.room ? !!position.seat && position.seat.seatId === model.room.mySeatId : position.player?.id === heroId();
    const face = <Show keyed when={String(position.seat?.seatId ?? position.slot)}>{_key => <SeatAvatar mine={position.mine} slot={position.slot} personality={position.personality} profile={position.seat?.profile} />}</Show>;
    const mode = () => position.player && _props.control(position.player!.id, position.player!.isHuman);
    const active = () => position.player && !model.over && model.game?.toAct === position.index;
    const visible = () => position.mine || model.stage === "showdown" && !position.player?.folded;
    const paid = () => position.player && model.results.reduce((sum, result) => sum + payout(result, position.player!.id), 0);
    const winner = () => !!position.paid;
    const previous = () => model.game?.history.findLast(move => move.playerId === position.player?.id);
    const expired = () => position.previous?.timedOut && !position.active && !position.winner && (position.player?.folded || position.previous === model.event);
    const last = () => position.player && model.game?.history.filter(event => event.playerId === position.player!.id && event.street === model.stage).at(-1);
    const label = () => position.player?.folded ? "Сброс" : position.player?.allIn ? "Олл-ин" : position.last ? verbs[position.last.type] : "";
    return <div class={["seat", "seat" + place, position.active ? "turn" : "", position.mine ? "mine" : "", position.winner ? "winner" : "", position.player?.folded ? "folded" : "", position.player?.allIn && !model.over ? "committed-all" : ""].join(" ")}>
      <Show keyed when={vacancy() === position.slot && model.room?.code}>{code => <Invite seat code={code}/>}</Show>
      {position.player && model.game ? <Show keyed when={position.player?.id}>{_id => {
        const initial = position.player!;
        const blinds = model.game!.bb;
        const occupant = () => position.player?.id === _id ? position.player : initial;
        return <>
        {position.mine && occupant().folded ? <Show keyed when={String("fold-" + model.hand)}>{_key => <FoldedPocket cards={occupant().hole} online={!!model.room} net={_props.net} />}</Show> : <Show keyed when={String("pocket-" + model.hand)}>{_key => <div class="pocket">{<For each={occupant().hole}>{(card, order) => <Show keyed when={String(model.hand + "-" + order() + "-" + position.visible)}>{_key => <PlayingCard card={position.visible ? card : undefined} delay={!position.mine && position.visible && model.over ? place * 40 + order() * 35 : 0} highlight={position.visible && _props.highlighted.includes(card)} />}</Show>}</For>}
        </div>}</Show>}
        <button class="seat-tag" data-player={occupant().id} data-paid={position.paid} data-net={(position.paid ?? 0) - occupant().totalCommitted} onClick={() => _props.inspect(occupant().id)}>
          {_props.animate && !position.mine && !occupant().folded && <>
            {position.active && (model.event?.added ?? 0) < 20 && <i class="pixel-fx fx-think" aria-hidden="true" />}
            {model.over && !position.winner && <i class="pixel-fx fx-loss" aria-hidden="true" />}
          </>}
          {model.over && model.room?.reactions?.[occupant().id] !== undefined ? <Show keyed when={String("reaction" + model.hand)}>{_key => <span class="table-emote" data-face={model.room!.reactions![occupant().id]}>{["Класс!", "Ого!", "GG"][model.room!.reactions![occupant().id]]}</span>}</Show> : _props.animate && model.over && position.winner && <Show keyed when={String("smile" + model.hand)}>{_key => <i class="pixel-fx fx-reaction" aria-hidden="true" />}</Show>}
          {face}
          <span class="identity"><span class="player-name">{position.seat?.profile?.displayName || (position.mine ? portrait()?.name || position.seat?.name || textState.t("Вы") : textState.playerName(occupant(), model.room))}</span>
          <span class="stack" aria-label={(textState.en ? "Chips: " : "Фишки: ") + occupant().stack}><span class="chip" />{contextState.blinds ? (occupant().stack / blinds).toLocaleString("ru-RU", {
                maximumFractionDigits: 1
              }) + " ББ" : <Show keyed when={String(model.hand + ":" + position.paid + ":" + _props.animate)}>{_key => <Counter amount={occupant().stack} paid={_props.animate ? position.paid ?? 0 : 0} delay={cashAt} />}</Show>}</span></span>
          {model.game?.button === position.index && <small class="dealer" title={textState.en ? "Dealer" : "Дилер"} aria-label={textState.en ? "Dealer" : "Дилер"} />}
          {position.mode && !position.seat?.away && position.seat?.connected !== false && <Assistance mode={position.mode} />}
          <Show when={position.seat && !position.seat.isBot && (position.seat.away || !position.seat.connected || position.seat.leaving) && position.seat}>{entry =>
            <span class="role"><SeatStatus seat={entry()} /></span>}
          </Show>
        </button>
        {position.expired ? <Show keyed when={String("expired-" + model.hand)}>{_key => <span class="move expired-move" role="status">
          <span aria-hidden="true">{textState.en ? "Time up" : "Время вышло"}</span><b>{describeMove(position.previous!, textState.en)}</b>
        </span>}</Show> : <Show keyed when={String("move-" + position.label + ":" + occupant().committed)}>{_key => <span class="move">
          {position.winner ? <><Crown /> {split() ? textState.t("Доля") : textState.t("Банк")} {position.paid}</> : occupant().folded && !position.mine ? textState.en ? "Fold" : "Пас" : model.over ? null : position.active ? position.mine ? textState.t("Ваш ход") : textState.t("Ход") : occupant().folded ? null : position.last?.type === "sb" || position.last?.type === "bb" ? <span class="blind" title={position.last.type === "sb" ? "Малый блайнд" : "Большой блайнд"}>{textState.t(position.label)}</span> : textState.t(position.label)}
          {!model.over && !occupant().folded && occupant().committed > 0 && <span class="stake" aria-label={"На столе " + occupant().committed}><ChipStack amount={occupant().committed} />{occupant().committed}</span>}
          {position.active && (model.room?.turnDeadline || !model.room && contextState.timer && position.mine) && <Show keyed when={String(model.actionKey)}>{_key => <TurnMeter hand={model.game!.handNumber} step={model.game!.history.length} mine={position.mine} deadline={model.room?.turnDeadline} paused={!model.room && (manualPause() || suspended())} />}</Show>}
        </span>}</Show>}
      </>;
      }}</Show> : <Show when={position.seat} fallback={model.room && !model.game && !model.room.mySeatId && <span class="seat-number">№ {position.slot + 1}</span>}>{waitingSeat =>
        <button type="button" class="seat-tag" onClick={() => _props.inspect(waitingSeat().seatId)}>{face}<span class="identity"><span class="player-name">{waitingSeat().profile?.displayName ?? textState.playerName({
              name: waitingSeat().name,
              isHuman: !waitingSeat().isBot
            })}</span><small><SeatStatus seat={waitingSeat()} /></small></span></button>}
      </Show>}
    </div>;
  });
}
