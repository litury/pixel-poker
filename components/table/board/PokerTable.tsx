import { untrack, For, createSignal, createMemo, Show } from "solid-js";
import { watch, observe, reference } from "@/client/reactivity";
import { useText } from "@/components/locale";
import { describeMove, pocketName, bestFive, collectAt, combinationOf, improvement, payoutTier, ChipStack } from "../tools";
import { payout, pot, positionName } from "@/lib/game";
import { Counter } from "@/components/arcade/Counter";
import { rivals } from "@/lib/game/crew";
import { useGame } from "@/store";
import type { Replay } from "@/lib/training/archive";
import { PlayingCard } from "@/components/cards";
import { TableSeats, Assistance, SeatStatus } from "./TableSeats";
import { SeatAvatar } from "./SeatAvatar";
import { useTableMotion } from "./useTableMotion";
import { Disclosure, Popup, useArcade } from "@/components/arcade";
import { cue, foley, playVoiceAsync, stopVoice, setTension, accent } from "@/components/arcade/audio";
import { clip } from "@/components/arcade/audio/coach";
import { impact } from "@/components/platform/host";
import { SERIES_LENGTH, readProfile, trainingTip } from "@/lib/training";
export const streets = {
  preflop: "Префлоп",
  flop: "Флоп",
  turn: "Тёрн",
  river: "Ривер",
  showdown: "Вскрытие"
};
function SkipNote(_props: {
  summary: string;
}) {
  const [visible, show] = createSignal(true);
  watch(() => [], () => {
    const timer = setTimeout(() => show(false), 2100);
    return () => clearTimeout(timer);
  });
  const contentView = () => {
    return visible() ? <span class="skip-note" role="status">{_props.summary}</span> : null;
  };
  return <>{contentView()}</>;
}
export function Results(_props: {
  replay: Replay;
}) {
  const textState = useText();
  const contentView = () => {
    if (!_props.replay.results?.length) return null;
    const total = () => (_props.replay.results ?? []).reduce((sum, result) => sum + result.amount, 0);
    return <Disclosure label={textState.en ? "Payouts" : "Выплаты"} icon="trophy" count={textState.t("Банк") + " " + total()}>
    {<For each={_props.replay.results}>{(result, index) => <section>
      {_props.replay.results!.length > 1 && <small>{index() ? (textState.en ? "Side pot " : "Доп. банк ") + index() : textState.en ? "Main pot" : "Основной банк"} · {result.amount}</small>}
      {<For each={result.winners}>{id => {
              const hole = _props.replay.shown[id];
              const five = hole ? bestFive([...hole, ..._props.replay.board]) : [];
              return <div>
          <div class="decision-grade"><span>{_props.replay.names[id]}</span><b class="profit">{payout(result, id)}</b></div>
          {!!five.length && <><small>{textState.t(combinationOf(five).name)}</small><div class="board winning-five">{<For each={five}>{card => <PlayingCard card={card} />}</For>}</div></>}
        </div>;
            }}</For>}
    </section>}</For>}
  </Disclosure>;
  };
  return <>{contentView()}</>;
}
const reducedMotion = "(prefers-reduced-motion: reduce)";
function listenMotion(_change: () => void) {
  const media = matchMedia(reducedMotion);
  media.addEventListener("change", _change);
  return () => media.removeEventListener("change", _change);
}
export function PokerTable(_props: {
  follow?: (_id: string, _enabled: boolean) => void;
  resume?: () => void;
  automatic?: boolean;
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
    get mode() {
      return mode();
    },
    get skipped() {
      return skipped();
    },
    get detail() {
      return detail();
    },
    get hand() {
      return hand();
    },
    get over() {
      return over();
    },
    get stage() {
      return stage();
    },
    get event() {
      return event();
    },
    get actionKey() {
      return actionKey();
    },
    get hero() {
      return hero();
    },
    get results() {
      return results();
    },
    get net() {
      return net();
    },
    get shared() {
      return shared();
    },
    get victory() {
      return victory();
    },
    get tier() {
      return tier();
    },
    get mainWinner() {
      return mainWinner();
    },
    get outcome() {
      return outcome();
    },
    get action() {
      return action();
    },
    get improved() {
      return improved();
    },
    get marked() {
      return marked();
    },
    get deadline() {
      return deadline();
    }
  };
  const textState = useText();
  const coachOn = createMemo(() => useGame(state => state.coachOn)),
    game = createMemo(() => useGame(state => state.game)),
    room = createMemo(() => useGame(state => state.room)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    stats = createMemo(() => useGame(state => state.stats)),
    seats = createMemo(() => useGame(state => state.seats)),
    practice = createMemo(() => useGame(state => state.practice)),
    reward = createMemo(() => useGame(state => state.reward)),
    decisions = createMemo(() => useGame(state => state.decisions)),
    mode = createMemo(() => useGame(state => state.mode)),
    clockSkew = createMemo(() => useGame(state => state.clockSkew)),
    skipped = createMemo(() => useGame(state => state.skipped));
  const [detail, inspect] = createSignal("");
  const hand = () => model.game?.handNumber;
  const over = () => model.game?.handOver;
  const teaching = () => model.room ? coachOn() : model.mode === "coach";
  const stage = () => model.game?.street;
  const event = () => model.game?.history.at(-1);
  const actionKey = () => model.hand + ":" + model.game?.history.length;
  const lastPlayed = reference("");
  const lastHand = reference<number | undefined>(undefined);
  const lastBoard = reference(0);
  const lastBest = reference(untrack(() => practice().best));
  const arcadeState = useArcade();
  const reduce = observe(listenMotion, () => matchMedia(reducedMotion).matches);
  const animate = () => arcadeState.options.motion && !reduce();
  const stageRef = useTableMotion(() => model.game, () => animate(), lastBoard);
  const hero = () => model.game?.players.find(player => player.id === heroId());
  const results = () => model.game?.results ?? [];
  const net = createMemo(() => {
    const player = model.hero;
    if (!player) return 0;
    return model.results.reduce((_sum, _result) => _sum + payout(_result, player.id), 0) - player.totalCommitted;
  });
  const split = () => model.results[0]?.winners.length > 1;
  const shared = () => split() && model.results[0].winners.includes(heroId());
  const victory = () => model.net > 0 && !model.shared;
  const tier = () => payoutTier(model.net, model.game?.bb ?? 2);
  const hole = () => model.hero && !model.hero?.folded && model.hero.hole.every(card => card >= 0) ? model.hero.hole : [];
  const cards = () => model.game && hole().length ? [...hole(), ...model.game.board] : [];
  const combination = () => combinationOf(cards());
  const rare = () => model.victory && model.stage === "showdown" && combination().level >= 6;
  const mainWinner = () => model.game?.players.find(player => player.id === model.game?.results?.[0]?.winners[0]);
  const outcome = () => model.hero?.folded && !split() && model.mainWinner ? textState.playerName(model.mainWinner, model.room) : textState.t(model.hero?.folded ? split() ? "Делёж" : "Пас" : model.shared ? "Делёж" : model.victory ? "Победа" : model.net < 0 ? "Поражение" : "Без потерь");
  const action = () => model.event?.type;
  const added = () => model.event?.added ?? 0;
  const bank = () => model.game ? pot(model.game) : 0;
  const myTurn = () => !!model.game && !model.over && model.game.players[model.game.toAct]?.id === heroId();
  const boardSize = () => model.game?.board.length ?? 0;
  const tension = () => !!model.game && !model.over && model.game.players.some(player => player.allIn && !player.folded);
  const raised = () => model.action === "raise" || model.action === "bet" || model.action === "allin";
  const improved = () => model.game && !model.over && hole().length ? improvement(hole(), model.game.board) : null;
  const marked = () => model.improved?.marked.join(",") ?? "";
  const level = () => model.improved?.level ?? 0;
  watch(() => [tension()], () => {
    setTension(tension());
    return () => setTension(false);
  });
  watch(() => [model.hand, boardSize(), model.marked, level(), animate(), stageRef], () => {
    if (!level() || !animate() || !stageRef.current) return;
    const values = model.marked.split(",");
    const color = level() >= 6 ? "#ffd465" : level() >= 3 ? "#60ffdb" : "#fff1a1";
    const matches = Array.from(stageRef.current.querySelectorAll<HTMLElement>(".board [data-card],.mine [data-card]")).filter(card => values.includes(card.dataset.card!));
    const pulses = matches.map((card, index) => card.animate([{
      translate: "0 0"
    }, {
      translate: "0 -9%",
      boxShadow: "0 0 0 2px " + color + ",0 0 16px " + color,
      filter: "brightness(1.18)"
    }, {
      translate: "0 0"
    }], {
      delay: 250 + (level() >= 4 ? index * 52 : 0),
      duration: level() >= 4 ? 530 : 360,
      iterations: level() === 2 ? 2 : 1
    }));
    return () => pulses.forEach(pulse => pulse.cancel());
  });
  const deadline = () => myTurn() ? model.room?.turnDeadline : null;
  const warned = reference<number | null>(null);
  watch(() => [model.deadline, clockSkew(), arcadeState.options.haptics], () => {
    const due = model.deadline;
    if (!due || warned.current === due) return;
    const timer = setTimeout(() => {
      if (due <= Date.now() + clockSkew() || document.hidden) return;
      warned.current = due;
      cue("warning");
      if (arcadeState.options.haptics) impact(true);
    }, Math.max(0, due - clockSkew() - Date.now() - 5000));
    return () => clearTimeout(timer);
  });
  watch(() => [model.actionKey, model.action, added(), boardSize(), model.hand, myTurn(), arcadeState.options.haptics, model.over, model.victory, rare(), model.net, model.shared, model.hero, practice(), model.room, model.reward, model.game, level(), raised(), model.results.length, decisions(), stageRef, model.event, heroId(), model.tier], () => {
    if (!model.action || !stageRef.current || lastPlayed.current === model.actionKey) return;
    lastPlayed.current = model.actionKey;
    if (model.event?.timedOut && model.event.playerId === heroId() && !document.hidden) cue("timeout");
    if (lastHand.current !== model.hand) {
      lastHand.current = model.hand;
      lastBoard.current = 0;
      if (!model.over) foley("deal");
    } else if (model.action === "fold" || model.action === "check") foley(model.action);else if (added() && !model.over) foley("chips", added());
    if (model.action === "allin" && !model.over) cue("allIn");else if (raised() && added() >= 20 && !model.over) cue("raise");
    if (boardSize() > lastBoard.current) {
      foley("flip", boardSize() - lastBoard.current);
      if (level()) accent(level());else if (boardSize() === 5 && !model.over) cue("river", .12);
    }
    lastBoard.current = boardSize();
    if (myTurn()) cue("turn", .08);
    if (arcadeState.options.haptics && !document.hidden && (myTurn() || model.over && model.victory || model.action === "allin")) impact(!!model.over || model.action === "allin");
    if (!model.over) return;
    if (!model.hero?.folded && model.hero) {
      cue(rare() || model.tier === 3 ? "rare" : model.victory ? model.tier === 2 ? "big" : "win" : model.shared || model.net === 0 ? "split" : "loss");
    }
    if (model.game && model.results.length) foley("collect", pot(model.game!), collectAt / 1000);
    if (!model.room) {
      if (practice().hands === SERIES_LENGTH && practice().best !== lastBest.current) cue("record", .74);else if (practice().hands === SERIES_LENGTH && !decisions().some(move => move.automatic)) cue("series", .74);else if (model.reward) cue("reward", .74);
      lastBest.current = practice().best;
    }
  });
  watch(() => [model.over, model.room, model.mode, arcadeState.options.mix.mode, arcadeState.options.sound, decisions(), model.net, model.hero?.folded, textState.en], () => {
    if (!model.over || model.room || model.mode !== "coach" || arcadeState.options.mix.mode === "off" || !arcadeState.options.sound || !decisions().length) return;
    const focus = trainingTip(readProfile().reviews);
    const street = focus?.street;
    const last = decisions().at(-1);
    const topic = focus && decisions().some(entry => entry.street === street) && (street === "preflop" || street === "flop" || street === "turn" || street === "river") ? street : model.net < 0 && !model.hero?.folded && last?.grade === "Best" ? "good" : null;
    if (!topic) return;
    const timer = setTimeout(() => void playVoiceAsync(clip(topic)), 1150);
    return () => {
      clearTimeout(timer);
      stopVoice();
    };
  });
  const highlighted = () => model.game && model.stage === "showdown" && model.mainWinner && model.mainWinner.hole.every(card => card >= 0) ? bestFive([...model.mainWinner.hole, ...model.game.board]) : [];
  const opponent = () => model.game?.players.find(player => player.id === model.detail);
  function control(_id: string, _human: boolean): "auto" | "coach" | "bot" | null {
    if (!_human) return "bot";
    const seat = model.room?.seats.find(entry => entry?.seatId === _id);
    if (seat?.auto || !model.room && _id === heroId() && (_props.automatic ?? false)) return "auto";
    if (seat?.coached || !model.room && _id === heroId() && teaching()) return "coach";
    return null;
  }
  const detailSeat = () => model.room?.seats.find(seat => seat?.seatId === model.detail);
  const detailMode = () => control(model.detail, !(detailSeat()?.isBot ?? !opponent()?.isHuman));
  const detailName = () => detailSeat()?.profile?.displayName ?? detailSeat()?.name ?? opponent()?.name ?? "";
  const detailStats = () => stats()[model.detail];
  const slot = () => seats().findIndex(seat => seat.id === model.detail);
  const moves = () => model.game?.history.filter(event => event.playerId === model.detail) ?? [];
  watch(() => [model.detail, !!detailSeat(), !!opponent()], () => {
    if (model.detail && !detailSeat() && !opponent()) inspect("");
  });
  const style = () => model.room ? detailSeat()?.personality : seats().find(seat => seat.id === model.detail)?.personality;
  const winningHand = () => highlighted().length ? combinationOf(highlighted()).name : model.stage === "showdown" ? "Вскрытие" : "Без вскрытия";
  return <section ref={_element => {
    stageRef.current = _element;
  }} data-level={level() || undefined} class={"stage" + (highlighted().length ? " revealed" : "") + (!model.over && raised() && added() >= 20 ? " big-raise" : "") + (tension() ? " tension" : "")} aria-label={textState.en ? "Table" : "Стол"}>
    <div class="rail"><div class="cloth" /></div>
    {!model.over && raised() && added() < 20 && model.action !== "allin" && <Show keyed when={String(model.actionKey)}>{_key => <div aria-hidden="true" class="felt-wave" />}</Show>}
    <div class="community">
      {model.game ? <>
        {model.over && model.hero ? <Show keyed when={String("result" + model.hand)}>{_key => <div role="status" aria-label={model.outcome + (textState.en ? ", stack change " : ", изменение вашего стека ") + model.net} class={"bank outcome " + (model.victory ? "won" : model.shared ? "split" : model.hero?.folded || model.net === 0 ? "neutral" : "lost") + (rare() || model.tier === 3 ? " premium" : model.tier === 2 ? " major" : "")}>
          {model.victory && <i class="prize-crown" aria-hidden="true" />}<span class="result-label">{model.outcome}</span>
          {animate() && highlighted().length > 0 && <i class="pixel-fx fx-combo" aria-hidden="true" />}
          {!model.hero?.folded && model.net !== 0 && <><b aria-hidden="true" style={{
                "min-width": String(Math.abs(model.net)).length + 1 + "ch"
              }}>{model.net > 0 ? "+" : "−"}<Show keyed when={String(String(animate()))}>{_key => <Counter amount={Math.abs(model.net)} paid={animate() && model.net > 0 ? model.net : 0} delay={220} />}</Show></b><span class="chip" /></>}
        </div>}</Show> : <div class="bank"><ChipStack amount={bank()} />{textState.t("Банк")} <b><Show keyed when={String(model.hand + ":" + bank() + ":" + animate())}>{_key => <Counter amount={bank()} paid={animate() ? added() : 0} delay={0} />}</Show></b>
          {!model.over && <span class="in-pot"><span>{textState.en ? "In" : "В игре"}</span> {model.game?.players.filter(player => !player.folded && !player.sittingOut).length}</span>}
        </div>}
        <div class="board">{Array.from({
            length: 5
          }, (_, index) => {
            const card = model.game?.board[index];
            return card === undefined ? <span class="card-slot" /> : <Show keyed when={String(model.hand + "-" + index)}>{_key => <PlayingCard card={card} delay={index < 3 || model.over ? index * 55 : 0} highlight={highlighted().includes(card)} />}</Show>;
          })}</div>
        {!model.room && model.skipped && model.skipped.hand === model.hand && !model.over && model.stage === "preflop" && <Show keyed when={String(model.hand)}>{_key => <SkipNote summary={model.skipped!.summary} />}</Show>}
        <Show keyed when={String(model.hand + ":" + model.stage + ":" + model.over)}>{_key => <div class="street">{model.over ? textState.t(winningHand()) : <>{model.stage && textState.t(streets[model.stage])}{combination().name && !model.hero?.folded ? <> · <strong>{textState.t(combination().name)}</strong></> : teaching() && !model.hero?.folded && model.stage === "preflop" && hole().length === 2 && <> · {pocketName(hole(), textState.t)}</>}</>}</div>}</Show>
      </> : model.room?.quick ? <div class="board">{Array.from({ length: 5 }, () => <span class="card-slot" />)}</div> : <div class="text-center">{model.room ? textState.t("Стол") + " " + model.room.code : textState.en ? "Connecting…" : "Подключение…"}<br /><small>{model.room?.mySeatId ? textState.en ? "Seated" : "Вы за столом" : model.room ? textState.en ? "Choose a seat" : "Выберите место" : ""}</small></div>}
    </div>
    <TableSeats animate={animate()} highlighted={highlighted()} net={model.net} inspect={inspect} control={control} />
    {animate() && model.over && model.victory && <Show keyed when={String("prize" + model.hand)}>{_key => <i class={"pixel-fx " + (rare() || model.tier === 3 ? "fx-royal" : model.tier === 2 ? "fx-payout major-payout" : "fx-payout")} aria-hidden="true" />}</Show>}
    <Show when={model.detail && (detailSeat() || opponent())}>
      <Popup menu title={detailName()} close={() => inspect("")}>
        <div class="player-summary">
          <SeatAvatar mine={model.detail === heroId()} profile={detailSeat()?.profile} personality={style()} slot={Math.max(0, slot())} />
          <div>
            <strong class="control-info">
              <Show when={detailSeat()} fallback={textState.en ? "Practice" : "Тренировка"}>{entry => <SeatStatus seat={entry()} />}</Show>
              <Show when={detailSeat()?.profile?.platform}>{platform => <small>{platform().toUpperCase()}</small>}</Show>
            </strong>
            <Show when={!detailSeat()?.away && detailSeat()?.connected !== false && !style()}>
              <span class="control-info"><Show when={detailMode()} fallback={textState.en ? "Manual" : "Вручную"}>{mode =>
                <><Assistance mode={mode()} />{mode() === "auto" ? textState.t("Авто") : textState.en ? "Coach" : "С тренером"}</>
              }</Show></span>
            </Show>
            <Show when={opponent()}>{player => <small>{model.game && positionName(model.game, model.game.players.indexOf(player()))}</small>}</Show>
          </div>
        </div>
        <Show when={style()}>{personality => <p class="note">{textState.en ? rivals[personality()].hintEn : rivals[personality()].hint}</p>}</Show>
        <Show when={detailSeat()?.leagueStats}>{rank => <div class="paired-actions">
          <span>{rank().rating} Elo · {textState.en ? "Wins" : "Побед"} {rank().wins}/{rank().games}</span>
          <button class="small-link" aria-pressed={rank().saved ? "true" : "false"} disabled={!_props.follow}
            onClick={() => _props.follow?.(model.detail, !rank().saved)}>
            {rank().saved ? textState.en ? "★ Saved" : "★ В избранном" : textState.en ? "☆ Save" : "☆ В избранное"}
          </button>
        </div>}</Show>
        <Show when={opponent()}>{player => <div class="rank-strip">
          <div>{textState.en ? "Stack" : "Стек"}<strong>{player().stack}</strong></div>
          <div>{textState.en ? "In pot" : "Вложено"}<strong>{player().totalCommitted}</strong></div>
          <div>{textState.en ? "Moves" : "Ходы"}<strong>{moves().length}</strong></div>
        </div>}</Show>
        <Show when={detailStats()}>{sample => <p class="note">
          {textState.en ? "Hands seen: " : "Раздач за столом: "}{sample().hands}
          {sample().hands >= 10 && (textState.en ? " · VPIP " : " · Вход в банк ") + Math.round(100 * sample().vpipHands / sample().hands) + "%"}
        </p>}</Show>
        <Show when={moves().length > 0}><Disclosure label={textState.en ? "This hand" : "Ходы раздачи"} icon="history">
          <For each={moves()}>{event => <div class="decision-grade"><small>{textState.t(streets[event.street])}</small><span>{describeMove(event, textState.en)}</span></div>}</For>
        </Disclosure></Show>
        {model.detail === heroId() && detailSeat()?.away && _props.resume && <button class="key mint" onClick={() => { inspect(""); _props.resume?.(); }}>{textState.en ? "Return to play" : "Вернуться к игре"}</button>}
      </Popup>
    </Show>
  </section>;
}
