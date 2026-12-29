import { For, useContext, createSignal, createMemo, Show } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import { useText } from "@/components/locale";
import { TableOptions, ChipStack } from "../tools";
import { legalActions, pot, type GameState } from "@/lib/game";
import { useArcade } from "@/components/arcade";
import { impact } from "@/components/platform/host";
import { actionMenu } from "@/lib/poker/spot";
import { useGame } from "@/store";
import { SERIES_LENGTH } from "@/lib/training";
import { autoDelay } from "../useAutoPlay";
import { TableStatus } from "./TableStatus";
export function actionTitle(_label: string) {
  return _label.replace(/fold/i, "Сброс").replace(/check/i, "Чек").replace(/call/i, "Колл").replace(/raise to/i, "Рейз до").replace(/bet/i, "Ставка").replace(/all-in/i, "Олл-ин");
}
export function Countdown(_props: {
  deadline: number;
}) {
  const text = useText();
  const skew = createMemo(() => useGame(state => state.clockSkew));
  const [seconds, setSeconds] = createSignal<number>();
  watch(() => [_props.deadline, skew()], () => {
    const update = () => setSeconds(Math.max(0, Math.ceil((_props.deadline - Date.now() - skew()) / 1000)));
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  });
  return <b role="timer" class={seconds() != null && (seconds() ?? Infinity) <= 8 ? "urgent" : "text-brass"}> {seconds() ?? "…"} {text.en ? "s" : "с"}</b>;
}
function TakeOver(_props: {
  action: string;
  stop: () => void;
  delay?: keyof typeof autoDelay;
}) {
  const textState = useText();
  const settings = useContext(TableOptions);
  return <button class="key mint next-hand take-control" data-delay={_props.delay} style={{
    "animation-duration": _props.delay ? autoDelay[_props.delay] / (settings.fastAuto ? 2 : 1) + "ms" : undefined
  }} onClick={() => _props.stop()}>
    <span>{_props.action}</span>{textState.en ? "Take control" : "Взять управление"}
  </button>;
}
export function ActionBar(_props: {
  auto: boolean;
  takeOver: () => void;
}) {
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
    get mode() {
      return mode();
    }
  };
  const textState = useText();
  const game = createMemo(() => useGame(state => state.game)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    startHand = createMemo(() => useGame(state => state.startHand)),
    room = createMemo(() => useGame(state => state.room)),
    kind = createMemo(() => useGame(state => state.kind)),
    skipFoldedHand = createMemo(() => useGame(state => state.skipFoldedHand)),
    practice = createMemo(() => useGame(state => state.practice)),
    manualPause = createMemo(() => useGame(state => state.manualPause)),
    togglePause = createMemo(() => useGame(state => state.togglePause)),
    botDelayMs = createMemo(() => useGame(state => state.botDelayMs)),
    nextBot = createMemo(() => useGame(state => state.nextBot)),
    advice = createMemo(() => useGame(state => state.advice)),
    coachOn = createMemo(() => useGame(state => state.coachOn)),
    mode = createMemo(() => useGame(state => state.mode));
  const contentView = () => {
    const panelState = {
      get actor() {
        return actor();
      },
      get hero() {
        return hero();
      },
      get hint() {
        return hint();
      },
      get step() {
        return step();
      }
    };
    const currentGame = model.game;
    if (!currentGame) return null;
    if (manualPause()) return <div class="actions"><button class="key gold next-hand" onClick={togglePause()}>{textState.t("Продолжить игру")}</button></div>;
    const acting = () => currentGame.players[currentGame.toAct];
    const actor = () => acting() && textState.playerName(acting(), model.room);
    const hero = () => currentGame.players.find(player => player.id === heroId());
    const seated = () => !model.room || !!model.room.mySeatId;
    const mine = () => !currentGame.handOver && acting()?.id === heroId() && seated();
    const hint = () => (model.room ? coachOn() : model.mode === "coach") && mine() && model.advice?.step === currentGame.history.length ? model.advice.decision.choice : undefined;
    if (_props.auto && !(currentGame.handOver && model.room?.canDeal)) {
      const choice = model.advice?.menu.find(option => option.id === panelState.hint);
      const action = currentGame.handOver ? textState.t("Следующая раздача") : mine() ? choice ? textState.en ? choice.label : actionTitle(choice.label) : textState.t("Считаю шансы…") : textState.t("Ходит") + " " + panelState.actor;
      const delay = currentGame.handOver && !model.room ? "next" : choice ? "decision" : undefined;
      return <div class="actions"><Show keyed when={String(currentGame.handNumber + ":" + currentGame.history.length + ":" + delay)}>{_key => <TakeOver delay={delay} action={textState.t("Авто") + " · " + action} stop={_props.takeOver} />}</Show></div>;
    }
    const step = () => kind() === "solo" && !botDelayMs() && !mine() && !currentGame.handOver;
    const automatic = () => panelState.hero && !panelState.hero.folded && !panelState.hero.allIn && !panelState.hero.sittingOut && !currentGame.handOver && (mine() || panelState.hero.needsToAct);
    return <div class={"actions" + (mine() ? " choosing" : "")} data-hint={panelState.hint}>
    {panelState.step && <button class="key mint next-hand" onClick={nextBot()}>{panelState.actor} ›</button>}
    {!_props.auto && automatic() && <Show keyed when={String([currentGame.handNumber, currentGame.street, currentGame.currentBet, panelState.hero?.committed, heroId()].join(":"))}>{_key => <Preselect mine={mine()} check={currentGame.currentBet === panelState.hero?.committed} />}</Show>}
    {currentGame.handOver ? <>
      {model.room ? <>
        <TableStatus deal deadline={model.room.nextHandAt} />
        {_props.auto && <button class="key mint stop-auto" onClick={_props.takeOver}>{textState.en ? "Stop auto" : "Стоп авто"}</button>}
      </> : practice().hands === SERIES_LENGTH ? <div class="series-actions">
          <button class="key gold next-hand" onClick={startHand()}>{textState.t("Новая серия")}</button>
          <a href="/league#friends">{textState.en ? "Friends" : "К друзьям"} ›</a>
        </div> : <button class="key gold next-hand solo-deal" onClick={startHand()}><i aria-hidden="true" class="deck-strip" />{textState.en ? "Deal" : "Раздать"}</button>}
    </> : kind() === "solo" && currentGame.players.find(player => player.id === heroId())?.folded ? <button class="key next-hand" onClick={skipFoldedHand()}>{textState.t("Пропустить ходы ботов")}</button> : mine() ? <Show keyed when={String(currentGame.handNumber + ":" + currentGame.history.length)}>{_key => <Decision game={currentGame} />}</Show> : panelState.step ? null : <TableStatus actor={acting()?.id} name={panelState.actor} deadline={model.room?.turnDeadline} />}
  </div>;
  };
  return <>{contentView()}</>;
}
function Preselect(_props: {
  mine: boolean;
  check: boolean;
}) {
  const textState = useText();
  const [armed, arm] = createSignal(false);
  const sent = reference(false);
  const humanAct = createMemo(() => useGame(state => state.humanAct)),
    suspended = createMemo(() => useGame(state => state.suspended));
  watch(() => [], () => {
    const reset = () => arm(false);
    document.addEventListener("visibilitychange", reset);
    return () => document.removeEventListener("visibilitychange", reset);
  });
  watch(() => [_props.mine, armed(), _props.check, humanAct(), suspended()], () => {
    if (!_props.mine || !armed() || sent.current || suspended()) return;
    sent.current = true;
    humanAct()({
      type: _props.check ? "check" : "fold"
    });
  });
  const contentView = () => {
    if (_props.mine || suspended()) return null;
    return <button class="preselect" aria-pressed={armed() ? "true" : "false"} title={textState.en ? "Canceled if the bet changes" : "Отменится при изменении ставки"} onClick={() => arm(!armed())}>
    {armed() ? "✓ " : ""}{_props.check ? textState.t("Авточек") : textState.t("Автопас")}
  </button>;
  };
  return <>{contentView()}</>;
}
function Decision(_props: {
  game: GameState;
}) {
  const model = {
    get room() {
      return room();
    },
    get advice() {
      return advice();
    },
    get amount() {
      return amount();
    }
  };
  const contextState = useContext(TableOptions);
  const textState = useText();
  const humanAct = createMemo(() => useGame(state => state.humanAct)),
    room = createMemo(() => useGame(state => state.room)),
    advice = createMemo(() => useGame(state => state.advice)),
    mode = createMemo(() => useGame(state => state.mode)),
    coachOn = createMemo(() => useGame(state => state.coachOn));
  const legal = () => legalActions(_props.game);
  const menu = () => actionMenu(_props.game);
  const [raise, openRaise] = createSignal(false);
  const [confirm, ask] = createSignal(false);
  const [amount, change] = createSignal(legal().minRaiseTo);
  const arcadeState = useArcade();
  const [draft, edit] = createSignal<string>();
  const protectedUntil = reference(0);
  const raiseButton = reference<HTMLButtonElement>(null);
  const amountInput = reference<HTMLInputElement>(null);
  const cancel = reference<HTMLButtonElement>(null);
  const returning = reference(false);
  watch(() => [raise(), confirm()], () => {
    if (confirm()) cancel.current?.focus();else if (raise()) (amountInput.current?.disabled ? cancel.current : amountInput.current)?.focus();else if (returning.current) raiseButton.current?.focus();
  });
  function closeRaise() {
    edit(undefined);
    returning.current = true;
    openRaise(false);
  }
  function confirmAll(_event: MouseEvent) {
    protectedUntil.current = _event.timeStamp + 300;
    ask(true);
  }
  function beginRaise(_event: MouseEvent) {
    protectedUntil.current = _event.timeStamp + 300;
    const enabled = model.room ? coachOn() : mode() === "coach";
    const suggested = enabled && model.advice?.step === _props.game.history.length ? menu().find(option => option.id === model.advice?.decision.choice)?.action.amount : undefined;
    change(suggested && suggested < legal().maxRaiseTo ? suggested : legal().minRaiseTo);
    openRaise(true);
  }
  const callAll = () => legal().canCall && legal().callAmount === _props.game.players[_props.game.toAct].stack;
  const call = () => humanAct()({
    type: "call"
  }, "call");
  const afterCall = () => pot(_props.game) + legal().callAmount;
  const presets = () => [legal().minRaiseTo, _props.game.currentBet + Math.round(afterCall() / 2), _props.game.currentBet + afterCall(), legal().maxRaiseTo];
  const labels = () => textState.en ? ["Min", "½ pot", "Pot", "Max"] : ["Мин", "½ банка", "Банк", "Макс"];
  const valid = () => draft() === undefined || /^\d+$/.test(draft() ?? "") && Number(draft()) >= legal().minRaiseTo && Number(draft()) <= legal().maxRaiseTo;
  function choose(_value: number) {
    edit(undefined);
    if (_value !== model.amount && presets().includes(_value) && arcadeState.options.haptics) impact(false);
    change(_value);
  }
  const allIn = () => model.amount === legal().maxRaiseTo;
  function submit(_event: MouseEvent) {
    if (!valid() || _event.timeStamp < protectedUntil.current) return;
    if (allIn()) confirmAll(_event);else humanAct()({
      type: legal().isBet ? "bet" : "raise",
      amount: model.amount
    });
  }
  const contentView = () => {
    if (confirm()) return <>
    <button ref={_element => {
        cancel.current = _element;
      }} class="key" onClick={() => ask(false)}>{textState.t("Назад")}</button>
    <button class="key red commit-all" onClick={event => {
        if (event.timeStamp < protectedUntil.current) return;
        if (callAll()) call();else humanAct()({
          type: "allin"
        }, "all_in");
      }}>{textState.t("Олл-ин")} · {_props.game.players[_props.game.toAct].stack}</button>
  </>;
    if (raise()) return <>
    <div class="wager" role="group" aria-label={textState.en ? "Bet size" : "Размер ставки"} onKeyDown={event => {
        if (event.key === "Escape") closeRaise();
      }}>
      <div class="presets">
        {<For each={presets()}>{(value, index) => <button disabled={value < legal().minRaiseTo || value > legal().maxRaiseTo} aria-pressed={valid() && model.amount === value ? "true" : "false"} onClick={() => choose(value)}>
          {labels()[index()]}
        </button>}</For>}
        <input type="text" inputmode="numeric" aria-label={textState.en ? "Exact amount" : "Точная ставка"} aria-invalid={!valid() ? "true" : "false"} value={draft() ?? String(model.amount)} onFocus={event => event.target.select()} onInput={event => {
            const value = event.target.value;
            edit(value);
            if (/^\d+$/.test(value) && Number(value) >= legal().minRaiseTo && Number(value) <= legal().maxRaiseTo) change(Number(value));
          }} onBlur={() => {
            if (valid()) edit(undefined);
          }} />
      </div>
      <button ref={_element => {
          cancel.current = _element;
        }} class="square cancel" aria-label={textState.en ? "Cancel bet" : "Отменить ставку"} onClick={closeRaise}>×</button>
      <button class="square" aria-label={textState.en ? "Decrease" : "Уменьшить"} disabled={model.amount <= legal().minRaiseTo} onClick={() => choose(model.amount - 1)}>−</button>
      <input ref={_element => {
          amountInput.current = _element;
        }} type="range" min={legal().minRaiseTo} max={legal().maxRaiseTo} value={model.amount} aria-label={textState.en ? "Amount" : "Сумма"} disabled={legal().minRaiseTo === legal().maxRaiseTo} style={{
          "background-size": 100 * (model.amount - legal().minRaiseTo) / Math.max(1, legal().maxRaiseTo - legal().minRaiseTo) + "% 7px,100% 11px"
        }} onInput={event => choose(Number(event.target.value))} />
      <button class="square" aria-label={textState.en ? "Increase" : "Увеличить"} disabled={model.amount >= legal().maxRaiseTo} onClick={() => choose(model.amount + 1)}>+</button>
      <button class="key gold submit-bet" disabled={!valid()} onClick={submit}>
        {!valid() ? legal().minRaiseTo + "…" + legal().maxRaiseTo : <>{allIn() ? textState.t("Олл-ин") : legal().isBet ? textState.t("Ставка") : textState.t("Рейз до")} <b><ChipStack amount={model.amount} />{model.amount}</b></>}
      </button>
    </div>
  </>;
    const quick = () => contextState.fastFold && !model.room;
    const fold = <button class="key red" disabled={!legal().canFold} aria-label={quick() ? textState.t("Быстрый сброс") : undefined} onClick={() => quick() ? useGame.getState().fastFold(_props.game) : humanAct()({
      type: "fold"
    }, "fold")}>
    {textState.t("Сброс")}{quick() && <span aria-hidden="true">»</span>}
  </button>;
    const increase = <button ref={_element => {
      raiseButton.current = _element;
    }} class="key gold" disabled={!legal().canRaise} onClick={beginRaise}>{legal().isBet ? textState.t("Ставка") : textState.t("Рейз")}</button>;
    return <>
    {contextState.foldLeft ? fold : increase}
    {legal().canCheck ? <button class="key mint" onClick={() => humanAct()({
        type: "check"
      }, "check")}>{textState.t("Чек")}</button> : legal().canCall && <button class="key mint" onClick={callAll() ? confirmAll : call}>{textState.t("Колл")} {legal().callAmount}</button>}
    {contextState.foldLeft ? increase : fold}
  </>;
  };
  return <>{contentView()}</>;
}
