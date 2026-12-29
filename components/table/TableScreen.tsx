import { createSignal, createMemo, Errored, lazy, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { reportFailure } from "@/client/diagnostic";
import { onMount, watch } from "@/client/reactivity";
import { useRouter } from "@/client/navigation";
import { useGame } from "@/store";
import { ActionBar, Countdown, MoveFeed, Coach, TableStatus, actionTitle } from "./controls";
import { PokerTable } from "./board";
import { Controls, Popup, Icon, LivePanel } from "@/components/arcade";
import { ConnectionIssue } from "@/components/roomSocket";
import { SERIES_LENGTH } from "@/lib/training";
import { TableOptions, TableSettings, useTableOptions } from "./tools";
import { useAutoPlay } from "./useAutoPlay";
import { useTablePresence } from "./useTablePresence";
import { useText } from "@/components/locale";
import { chips, signed } from "@/lib/room/progress";
const Analysis = lazy(() => import("./review"));
export function TableScreen(_props: {
  management?: JSX.Element;
  connected?: boolean;
  quickLimit?: string;
  moving?: boolean;
  changeTable?: (_key: string) => void;
  resume?: () => void;
  leave?: (_afterHand: boolean) => void;
  league?: {
    follow: (_id: string, _enabled: boolean) => void;
    exit: () => void;
    rating: number;
    rounds: number;
    friendly?: boolean;
  };
}) {
  const model = {
    get game() {
      return game();
    },
    get room() {
      return room();
    },
    get reward() {
      return reward();
    },
    get progress() {
      return progress();
    },
    get profit() {
      return profit();
    },
    get session() {
      return session();
    },
    get active() {
      return active();
    },
    get hero() {
      return hero();
    },
    get seat() {
      return seat();
    },
    get deadline() {
      return deadline();
    }
  };
  const router = useRouter();
  const [exit, setExit] = createSignal<"now" | "later" | "resign" | null>(null);
  const [unconfirmed, setUnconfirmed] = createSignal(false);
  const [coachFailed, setCoachFailed] = createSignal(false);
  const pendingExit = () => !!exit() && !unconfirmed() && !(exit() === "later" && model.seat?.leaving);
  const tableOptionsState = useTableOptions();
  const textState = useText();
  const game = createMemo(() => useGame(state => state.game)),
    room = createMemo(() => useGame(state => state.room)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    kind = createMemo(() => useGame(state => state.kind)),
    newSession = createMemo(() => useGame(state => state.newSession)),
    practice = createMemo(() => useGame(state => state.practice)),
    reward = createMemo(() => useGame(state => state.reward));
  const done = () => practice().hands === SERIES_LENGTH;
  const review = createMemo(() => {
    if (!done() || kind() !== "solo" || !model.game?.handOver) return;
    const hands = useGame(state => state.history).slice(-SERIES_LENGTH);
    for (const hand of hands.reverse()) {
      const move = hand.decisions.find(entry => !entry.automatic && entry.grade === "Mistake");
      if (move) return {hand:hand.hand,move};
    }
  });
  const fresh = () => done() && !model.game?.handOver;
  const progress = () => fresh() ? 0 : practice().hands;
  const profit = () => fresh() ? 0 : practice().net;
  const [panel, show] = createSignal<"history" | "room" | "new" | "quit" | null>(null);
  const session = () => model.room?.session;
  const autoPlayState = useAutoPlay(() => _props.connected ?? true, () => !!panel() || pendingExit(), () => tableOptionsState.settings.fastAuto);
  watch(() => [kind(), panel()], () => {
    if (kind() !== "solo" || panel() !== "history") return;
    const state = useGame.getState();
    if (state.manualPause) return;
    state.togglePause();
    return () => {
      const current = useGame.getState();
      if (current.kind === "solo" && current.manualPause) current.togglePause();
    };
  });
  const active = () => kind() === "solo" || model.room?.started && model.game;
  const hero = () => model.game?.players.find(player => player.id === heroId());
  const seat = () => model.room?.seats.find(entry => entry?.seatId === model.room?.mySeatId);
  const summary = useTablePresence(() => !!model.active && (kind() === "solo" ? !done() && !useGame(state => state.manualPause) : !!model.seat && !model.seat.away), () => room(), () => _props.connected ?? true, () => textState.en);
  const playing = () => model.room?.quick && model.hero && !model.game?.handOver && !model.seat?.leaving;
  watch(() => [], () => {
    const sync = () => window.dispatchEvent(new Event("pixel-navigation"));
    sync();
    return () => {
      queueMicrotask(sync);
    };
  });
  watch(() => [exit(), model.room, model.seat, _props.connected ?? true, router], () => {
    if (exit() && exit() !== "resign" && model.room && (_props.connected ?? true) && (!model.room.mySeatId || exit() === "now" && model.seat?.leaving)) router.replace("/");
  });
  watch(() => [pendingExit(), _props.connected], () => {
    if (!pendingExit()) return;
    const fail = () => {
      setUnconfirmed(true);
      show("quit");
    };
    if (_props.connected === false) return fail();
    const timeout = window.setTimeout(fail, 5000);
    return () => clearTimeout(timeout);
  });
  function depart(_when: "now" | "later" | "resign") {
    if (_props.connected === false || pendingExit()) return;
    setUnconfirmed(false);
    setExit(_when);
    show(null);
    if (_when === "resign") _props.league?.exit();
    else _props.leave?.(_when === "later");
  }
  const controls = () => model.active && (kind() === "solo" || !!model.room?.mySeatId);
  const quick = () => !!(_props.quickLimit || model.room?.quick);
  const waiting = () => quick() && (!model.active || !model.hero || model.seat?.away);
  const waitingText = () => {
    if (!_props.connected) return textState.en ? "Connecting…" : "Подключаемся…";
    if (model.seat?.away) return textState.en ? "On break" : "Вы на паузе";
    if (model.room?.waitingForSeat) return textState.en ? "You join next hand" : "Вступите со следующей раздачи";
    return model.seat ? (textState.en ? "Waiting for cards" : "Ждём раздачу") : (textState.en ? "Finding a seat" : "Ищем место");
  };
  const turn = () => model.game && !model.game.handOver && model.game.players[model.game.toAct]?.id === heroId();
  const deadline = () => model.room?.turnDeadline ?? model.room?.nextHandAt;
  const clock = () => model.active && model.room && controls() ? <span class="panel-clock">{textState.t(turn() ? "Ваш ход" : model.game?.handOver ? "Далее" : "Соперник")} {model.deadline && <Countdown deadline={model.deadline} />}</span> : null;
  const heading = () => {
    let title: JSX.Element = "PIXEL POKER";
    if (model.room?.wallet) {
      title = <span class="session-net" aria-label={textState.en ? "Balance" : "Баланс"}><span class="chip" /> {chips(model.room.wallet.balance)}</span>;
    } else if (model.session) {
      const label = model.session!.lastAuto ? textState.t("Авто") : textState.en ? "Session" : "Сессия";
      title = <Show keyed when={String(model.session!.hands)}>{_key => <span class="session-net">{label} {signed(model.session!.lastAuto ? model.session!.auto : model.session!.manual)}</span>}</Show>;
    }
    return title;
  };
  const subheading = () => {
    let subtitle = (model.room?.code ?? "…") + (model.game ? " · №" + model.game.handNumber : "");
    if (_props.league) {
      const label = _props.league.friendly ? textState.t("Без Elo") : textState.t("Лига") + " · " + _props.league.rating + " Elo";
      subtitle = label + " · " + model.game?.handNumber + "/" + _props.league.rounds;
    } else if (kind() === "solo") {
      subtitle = autoPlayState.enabled ? textState.en ? "Auto · no XP" : "Авто · без XP" : textState.t("Серия") + " " + model.progress + "/" + SERIES_LENGTH + " · " + signed(model.profit);
    } else if (quick()) {
      const limit = model.game ? model.game.sb + "/" + model.game.bb : _props.quickLimit;
      if (model.room?.wallet?.bonus) return (textState.en ? "Bonus +" : "Начислено +") + model.room.wallet.bonus;
      const seats = model.room?.seats.filter(seat => !!seat);
      if (!seats?.length) return (textState.en ? "Quick table " : "Быстрый стол ") + limit;
      const bots = seats.filter(seat => seat.isBot).length;
      const people = seats.length - bots;
      return <span class="table-counts">
        {limit}
        <span title={textState.en ? "Players" : "Люди"}><i class="people-strip" aria-hidden="true" />{people}</span>
        <span title={textState.en ? "Bots" : "Боты"}><i class="bot-strip" aria-hidden="true" />{bots}</span>
      </span>;
    }
    return subtitle;
  };
  const seated = createMemo(() => !!(_props.league || _props.leave && model.room?.mySeatId));
  const navigation = () => seated() ? <button class="square table-back" disabled={pendingExit()} aria-label={_props.league ? textState.t("Сдаться") : textState.en ? "Leave table" : "Выйти из-за стола"} onClick={() => show("quit")}><Icon name="exit" /></button> : <a href="/" data-replace="yes" class="square table-back" aria-label={textState.t("В лобби")}><Icon name="exit" /></a>;
  return <TableOptions value={{
    get fastAuto() {
      return tableOptionsState.settings.fastAuto;
    },
    get timer() {
      return tableOptionsState.settings.timer;
    },
    get blinds() {
      return tableOptionsState.settings.blinds;
    },
    get fastFold() {
      return tableOptionsState.settings.fastFold;
    },
    get foldLeft() {
      return tableOptionsState.settings.foldLeft;
    }
  }}><LivePanel value={clock}><main class="game-shell">
    <div class="lake-life" aria-hidden="true">
      <div class="lake-scene"><i class="dusk-cloud" /><i class="moon-path" /><i class="cabin" /></div>
      <i class="night-stars" /><i class="meteor" /><i class="firefly" /><i class="firefly" />
    </div>
    <header class="toolbar">
      {!model.game && !quick() && navigation()}
      <div class="table-title">{heading()}<small class={model.room?.quick ? "quick-count" : undefined}>{subheading()}</small>
        {kind() === "solo" && <span class="series-track"><span style={{
                "width": model.progress * 100 / SERIES_LENGTH + "%"
              }} /></span>}
      </div>
      {_props.management && (model.active || quick()) && <button class="square" disabled={!model.room} onClick={() => show("room")}>{textState.t("Стол")}</button>}
      {kind() === "solo" && <button class="square restart" aria-label={textState.t("Новый стол")} onClick={() => show("new")}>↻</button>}
      <button class="square" aria-label={textState.t("История")} onClick={() => show("history")}><Icon name="history" /></button>
      <Controls><TableSettings toggle={tableOptionsState.toggle} /></Controls>
    </header>
    {!(_props.connected ?? true) && <ConnectionIssue playing={!!model.active} />}
    {_props.connected && summary() && <span class="notice" role="status">{summary()}</span>}
    {_props.connected && !summary() && autoPlayState.interrupted && model.seat?.coached && !waiting() && <span class="notice" role="status">{textState.en ? "Autoplay stopped" : "Авто выключено"}</span>}
    <PokerTable automatic={autoPlayState.enabled} resume={_props.connected ? _props.resume : undefined} follow={_props.connected ? _props.league?.follow : undefined} />
    {model.game ? <MoveFeed navigation={navigation()} leaving={!!model.seat?.leaving} /> :
      quick() && <div class="move-feed"><span class="recent">{textState.t("Ходы раздачи")}</span>{navigation()}</div>}
    <div class={"console" + (quick() || controls() && model.hero ? " coached" : "")}>
      {!quick() && model.seat?.away && model.active ? <button class="key mint" onClick={_props.resume}>Вернуться к игре</button> : !autoPlayState.enabled && kind() === "solo" && done() && model.game?.handOver ? <button class="series-end finish-series" onClick={() => show("history")}>
          <strong>{textState.en?"Total":"Итог"} {signed(model.profit)} · +{practice().xp} XP</strong>
          <Show when={review()} fallback={!!practice().decisions && <span>{textState.en?"Good plays":"Хороших ходов"}: {practice().accurate}/{practice().decisions}</span>}>
            {entry=><span>№{entry().hand} · {textState.en ? "Coach: "+entry().move.coachLabel : "Совет: "+actionTitle(entry().move.coachLabel)}</span>}
          </Show>
          <small>{textState.en?"Best":"Рекорд"} {practice().best} · {textState.en?"Review":"Разбор"} ›</small>
        </button> : !autoPlayState.enabled && kind() === "solo" && model.game?.handOver && model.reward ? <a class="series-end" href="/profile">★ {model.reward} ›</a> : (quick() || controls() && model.hero) && (coachFailed() ? <div class="coach" role="status">
            <button class="radio-prompt" onClick={() => setCoachFailed(false)}>
              {textState.en ? "Manual play. Retry coach" : "Играйте вручную. Вернуть тренера"}
            </button>
          </div> : <Errored fallback={_error => {
          const failure = _error();
          onMount(() => {
            setCoachFailed(true);
            autoPlayState.stop();
            reportFailure("coach", failure);
          });
          return null;
        }}>
          <Coach status={waiting() ? waitingText() : undefined} auto={autoPlayState.enabled} setAuto={autoPlayState.setAuto} />
        </Errored>)}
      {_props.moving ? <div class="actions" role="status">{textState.en ? "Settling hand…" : "Ждём итог раздачи…"}</div> :
      model.room?.quick && model.room.tableKey && model.hero?.folded && !model.game?.handOver && !autoPlayState.enabled && !pendingExit() && !model.seat?.leaving && !waiting() && _props.connected && _props.changeTable ?
        <div class="actions"><button class="key next-hand" onClick={() => {
          if (model.room?.tableKey) _props.changeTable?.(model.room.tableKey);
        }}>{textState.en ? "Switch tables after hand" : "Сменить стол после раздачи"}</button></div> :
      pendingExit() ? <div class="actions" role="status">{textState.en ? "Leaving…" : "Выходим…"}</div> : waiting() ? <div class="actions">
        {model.seat?.away ? <button class="key mint" disabled={!_props.connected} onClick={_props.resume}>{textState.en ? "Return to play" : "Вернуться к игре"}</button> :
          <TableStatus deal deadline={model.room?.nextHandAt} />}
      </div> : model.active && (_props.connected ?? true) && !model.room?.waitingForSeat && <ActionBar auto={autoPlayState.enabled} takeOver={() => autoPlayState.setAuto(false)} />}
      {!quick() && !model.active && _props.management}
      {!quick() && model.active && !model.room?.mySeatId && _props.management && <button class="key mint" onClick={() => show("room")}>Занять место</button>}
    </div>
    {panel() === "quit" && (unconfirmed() || _props.connected === false) ? <Popup title={textState.en ? "Exit not confirmed" : "Выход не подтверждён"} close={() => show(null)}>
      <div class="exit-sheet">
        <p>{textState.en ? "The server cannot confirm your exit. Play continues without you." : "Сервер не может подтвердить выход. Игра продолжится без вас."}</p>
        <div class="paired-actions">
          {exit() && _props.connected ? <button class="key" onClick={() => depart(exit()!)}>{textState.en ? "Retry" : "Повторить"}</button> :
          <button class="key" onClick={() => show(null)}>{textState.en ? "Wait" : "Подождать"}</button>}
          <a class="key red" href="/" data-replace="yes">{textState.t("В лобби")}</a>
        </div>
      </div>
    </Popup> : panel() === "quit" && !_props.league ? <Popup title={textState.en ? "Leave table?" : "Выйти из-за стола?"} close={() => show(null)}>
      <div class="exit-sheet">
        <p>{model.hero && !model.game?.handOver ? textState.en ? "If you leave now, the table will check when possible or fold. Chips already in the pot stay in play." : "При выходе стол сыграет чек или сбросит карты, если нужен колл. Ставки останутся в банке." : textState.en ? "Your seat will be released." : "Ваше место освободится."}</p>
        {playing() && <button class="key gold" disabled={!(_props.connected ?? true)} onClick={() => depart("later")}>{textState.en ? "Leave after hand" : "Выйти после раздачи"}</button>}
        <div class="paired-actions">
          <button class="key" onClick={() => show(null)}>{textState.t("Продолжить")}</button>
          <button class="key red" disabled={!(_props.connected ?? true)} onClick={() => depart("now")}>{textState.en ? "Leave now" : "Выйти сейчас"}</button>
        </div>
      </div>
    </Popup> : panel() === "quit" && _props.league ? <Popup title={textState.t("Сдаться?")} close={() => show(null)}>
      <p>{textState.en ? <>Your opponent wins. {_props.league.friendly ? "Your rating stays the same." : "Your rating will drop."}</> : <>Сопернику засчитается победа. {_props.league.friendly ? "Рейтинг не изменится." : "Ваш рейтинг снизится."}</>}</p>
      <div class="paired-actions exit-duel">
        <button class="key" onClick={() => show(null)}>{textState.t("Продолжить")}</button>
        <button class="key red" disabled={!(_props.connected ?? true)} onClick={() => depart("resign")}>{textState.t("Сдаться")}</button>
      </div>
    </Popup> : panel() === "history" ? <Analysis close={() => show(null)} /> : panel() && <Popup menu title={textState.t(panel() === "room" ? "Стол" : "Начать заново?")} close={() => show(null)}>
      {panel() === "room" ? _props.management : <>
        <p>{textState.en ? "Everyone starts with 200 chips. Past hands are available in History in the lobby." : "Все начнут с 200 фишек. Прошлые раздачи можно открыть в истории из лобби."}</p>
        <button class="key gold" onClick={() => {
              newSession()();
              show(null);
            }}>{textState.t("Новый стол")}</button>
      </>}
    </Popup>}
  </main></LivePanel></TableOptions>;
}
