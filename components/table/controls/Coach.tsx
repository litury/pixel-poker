import { For, createSignal, createMemo, Show } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import { useGame } from "@/store";
import type { DecisionRecord } from "@/lib/training/archive";
import { actionTitle, Countdown } from "./ActionBar";
import { Disclosure, Popup, Icon, useArcade } from "@/components/arcade";
import { readProfile, trainingTip } from "@/lib/training";
import { rivals } from "@/lib/game/crew";
import { count, track } from "@/lib/analytics";
import { clip, topicFor } from "@/components/arcade/audio/coach";
import { useText } from "@/components/locale";
import { positions } from "@/lib/coach/preflop";
import { positionName } from "@/lib/game";
import type { HandRecord } from "@/lib/training/archive";
import { playVoiceAsync, stopVoice, watchVoice, whenAudioReady } from "@/components/arcade/audio";
import { percent, signed } from "@/lib/room/progress";
function sessionNote(_history: HandRecord[], _en: boolean) {
  const hands = _history.slice(-20).filter(record => !record.decisions.some(move => move.automatic));
  if (hands.length < 5) return;
  const folds = hands.filter(record => record.replay.outcome === "Пас").length;
  const net = hands.reduce((total, record) => total + record.net, 0);
  const change = signed(net);
  if (hands.at(-1)?.replay.outcome === "Пас") {
    const position = hands.at(-1)?.decisions[0]?.position;
    const similar = position ? hands.filter(record => record.decisions[0]?.position === position) : [];
    if (position && similar.length >= 4) {
      const count = similar.filter(record => record.decisions.some(move => move.street === "preflop" && move.chosen === "fold")).length;
      return position + (_en ? " · Preflop folds: " : " · Пас до флопа: ") + count + "/" + similar.length;
    }
    return _en ? "Folded " + folds + " of " + hands.length + " hands." : "Пас в " + folds + " из " + hands.length + " раздач.";
  }
  return _en ? hands.length + " hands: " + change + " chips." : "За " + hands.length + " раздач: " + change + " фишек.";
}
function explain(_choice: DecisionRecord["coachChoice"], _equity: number, _threshold: number | null) {
  if (_choice === "check") return "Можно не ставить и остаться в игре.";
  if (_choice === "fold") return _threshold != null && _equity < _threshold ? "Колл слишком дорог." : "Лучше сохранить фишки.";
  if (_choice === "call") return _threshold != null && _equity >= _threshold ? "Шансов хватает для колла." : "Уравняйте ставку без повышения.";
  if (_choice === "all_in") return "Поставьте все оставшиеся фишки.";
  return _equity >= .5 ? "Сильная рука. Можно увеличить банк." : "Ставка может заставить соперников сбросить карты.";
}
function CoachRadio() {
  const radio = reference<HTMLSpanElement>(null);
  watch(() => [], () => watchVoice(level => {
    if (radio.current) radio.current.dataset.voice = String(level);
  }));
  return <span ref={_element => {
    radio.current = _element;
  }} class="radio" aria-hidden="true" />;
}
function CoachLine(_props: {
  text: string;
  animate: boolean;
}) {
  const contentView = () => {
    if (!_props.animate) return <span>{_props.text}</span>;
    const characters = () => Array.from(_props.text);
    const pace = () => Math.min(17, 580 / characters().length);
    return <span class="coach-line">
    <span class="sr-only">{_props.text}</span>
    <span aria-hidden="true">{<For each={characters()}>{(letter, index) => <span style={{
            "animation-delay": index() * pace() + "ms"
          }}>{letter}</span>}</For>}</span>
  </span>;
  };
  return <>{contentView()}</>;
}
export function Coach(_props: {
  status?: string;
  auto: boolean;
  setAuto: (on: boolean) => void;
}) {
  const model = {
    get game() {
      return game();
    },
    get advice() {
      return advice();
    },
    get room() {
      return room();
    },
    get current() {
      return current();
    },
    get best() {
      return best();
    },
    get text() {
      return text();
    },
    get threshold() {
      return threshold();
    },
    get previous() {
      return previous();
    },
    get folded() {
      return folded();
    },
    get tip() {
      return tip();
    },
    get topic() {
      return topic();
    }
  };
  const textState = useText();
  const history = createMemo(() => useGame(state => state.history));
  const game = createMemo(() => useGame(state => state.game)),
    mode = createMemo(() => useGame(state => state.mode)),
    advice = createMemo(() => useGame(state => state.advice)),
    coachOn = createMemo(() => useGame(state => state.coachOn)),
    setMode = createMemo(() => useGame(state => state.setMode)),
    heroId = createMemo(() => useGame(state => state.heroId)),
    setCoach = createMemo(() => useGame(state => state.setCoach)),
    room = createMemo(() => useGame(state => state.room)),
    decisions = createMemo(() => useGame(state => state.decisions)),
    seats = createMemo(() => useGame(state => state.seats));
  const arcadeState = useArcade();
  const speaking = () => arcadeState.options.sound && !!arcadeState.options.mix.speech && arcadeState.options.mix.mode !== "off";
  const [detail, setDetail] = createSignal<"manual" | "stopped">();
  const enabled = () => !_props.status && (model.room ? coachOn() : mode() === "coach");
  const mine = () => model.game && !model.game.handOver && model.game.players[model.game.toAct]?.id === heroId();
  const current = () => mine() && enabled() && model.advice?.step === model.game?.history.length ? model.advice : null;
  const best = () => model.current?.menu.find(option => option.id === model.current?.decision.choice);
  const text = () => model.best ? textState.en ? model.best.label : actionTitle(model.best.label) : "";
  const threshold = () => model.current?.facts.potOdds;
  const previous = () => enabled() && model.game?.handOver ? decisions().at(-1) : undefined;
  const folded = () => model.game?.players.find(player => player.id === heroId())?.folded;
  const context = () => {
    const game = model.game;
    if (!enabled() || !game || mine() || model.tip) return;
    const last = decisions().at(-1);
    if (model.folded && last?.chosen === "fold") {
      const equity = (textState.en ? "Equity at fold ≈" : "Эквити при пасе ≈") + percent(last.equity);
      return last.potOdds ? equity + (textState.en ? " · Call " : " · Для колла ") + percent(last.potOdds) : equity;
    }
    if (game.handOver || model.folded) return;
    const index = game.players.findIndex(player => player.id === heroId());
    if (index < 0) return;
    const position = positionName(game, index);
    const count = game.players.filter(player => !player.sittingOut && !player.folded && player.id !== heroId()).length;
    return textState.en ? position + " · Opponents: " + count : (positions[position] ?? position) + " · Соперников: " + count;
  };
  const grades = () => ({
    Best: "Точный ход",
    Good: "Хороший ход",
    Questionable: "Спорный ход",
    Mistake: "Возможная ошибка"
  });
  const goodFold = () => model.folded && decisions().at(-1)?.grade === "Best";
  const title = () => !enabled() ? "Тренер" : model.current ? model.text : mine() ? "Считаю шансы…" : goodFold() ? "Верный пас" : model.previous ? grades()[model.previous.grade] : model.game?.handOver ? "Раздача завершена" : model.folded ? "Вы сбросили" : "Тренер";
  const aggressor = createMemo(() => {
    const street = model.game?.street;
    const ownId = heroId();
    return model.current && model.game?.history.findLast(_entry =>
      _entry.street === street && _entry.playerId !== ownId && ["raise", "bet", "allin"].includes(_entry.type));
  });
  const rival = () => model.room ? undefined : model.game?.players.find(player => player.id === aggressor()?.playerId);
  const personality = () => rival()?.folded ? undefined : seats().find(seat => seat.id === rival()?.id)?.personality;
  const focus = () => enabled() && !model.room && model.game?.handOver ? trainingTip(readProfile().reviews) : null;
  const tip = () => !textState.en && focus() && decisions().some(entry => entry.street === focus()?.street) ? focus() : null;
  const englishComment = () => model.current ? model.threshold != null && model.threshold > 0 ? "Break-even equity: " + percent(model.threshold) : model.best?.id === "check" ? "No need to bet here." : "Consider your position and stack." : model.previous ? "Your play: " + model.previous.chosenLabel + " · Coach: " + model.previous.coachLabel : mine() ? "Comparing actions…" : "Waiting for the next decision.";
  const [dismissed, dismiss] = createSignal(false);
  try { dismiss(localStorage.getItem("pixel-intro-done") === "1"); } catch {}
  const intro = createMemo(() => !dismissed() && !model.room && !_props.auto && !!model.game?.handNumber && readProfile().hands < 3);
  function finishIntro(_skip:boolean) {
    dismiss(true);
    try { localStorage.setItem("pixel-intro-done","1"); } catch {}
    count(_skip ? "tutorial_skip" : "tutorial_complete");
  }
  watch(() => [model.game?.handOver, model.game?.handNumber], () => {
    if (!dismissed() && !model.room && !_props.auto && enabled() && model.game?.handOver && readProfile().hands === 3) finishIntro(false);
  });
  const reason = () => intro() && model.best?.id.startsWith("raise") ? "Рейз повышает ставку. Выберите сумму." : model.current?.strategy?.cls.endsWith("s") && model.best?.id === "fold" && !model.current.strategy.raises ? "Одной масти мало для входа." : model.current?.strategy?.reason;
  const lesson = () => {
    if (!intro() || model.current || mine() || model.folded || model.game?.handOver || !enabled() || _props.status) return;
    if (model.game?.street === "preflop") return textState.en ? "Only you see your two cards. The blinds are in the pot." : "Две нижние карты только ваши. Блайнды уже в банке.";
    if (model.game?.street === "flop") return textState.en ? "Everyone shares the three cards in the middle." : "Три карты в центре общие для всех.";
    if (model.game?.street === "river") return textState.en ? "Your best five cards count." : "Сравниваем лучшие пять карт из семи.";
  };
  const insight = () => enabled() && !_props.auto && !model.room && !model.tip && model.game?.handOver && model.game.handNumber % 5 === 0 ? sessionNote(history(), textState.en) : undefined;
  const comment = () => insight() ?? lesson() ?? context() ?? (textState.en ? englishComment() : model.tip ? model.tip.text : model.current ? reason() ?? explain(model.current.decision.choice, model.current.equity, model.threshold ?? null) : model.previous ? intro() ? "Откройте историю для разбора ходов." : "Ваш ход: " + actionTitle(model.previous.chosenLabel) + " · Совет: " + actionTitle(model.previous.coachLabel) : mine() ? "Сравниваю ходы." : model.game?.handOver ? "Результат в истории." : model.folded ? model.room ? "Ждём следующую раздачу." : "Можно пропустить ходы ботов." : "Подскажу, когда придёт ваш ход.");
  const basic = () => model.current && model.best ? topicFor(arcadeState.options.mix.mode, model.best.id, model.current.equity, model.threshold ?? null, model.current.facts.street, model.best.cost >= model.current.facts.stack || model.current.facts.toCall >= model.current.facts.stack, model.best.action.type === "bet") : null;
  const topic = () => basic() && model.current?.strategy && model.best?.id === "fold" && !model.current.strategy.raises ? model.current.strategy.cls.endsWith("s") ? "suitedPass" : "fold" : basic() && model.current?.strategy && !model.current.strategy.raises && model.best?.id.startsWith("raise") ? "opening" : basic() && model.current?.draw && model.best?.id === "check" ? "drawCheck" : basic();
  const step = () => model.current?.step;
  watch(() => [model.game?.handNumber, step()], () => setDetail(undefined));
  watch(() => [model.topic, step(), speaking(), textState.en], () => {
    const voiceTopic = model.topic;
    if (!speaking() || !voiceTopic) return;
    let timer: ReturnType<typeof setTimeout>;
    const unsubscribe = whenAudioReady(() => {
      timer = setTimeout(() => void playVoiceAsync(clip(voiceTopic)), 180);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
      stopVoice();
    };
  });
  return <div class="coach">
    <button class="radio-prompt" disabled={!model.current && !lesson()} title={model.current ? textState.t("Подробные расчёты") : undefined} onClick={() => {
      if (lesson()) return finishIntro(true);
      track("coach_detail");
      setDetail(_props.auto ? "stopped" : "manual");
      if (_props.auto) _props.setAuto(false);
    }}>
      <span class="coach-copy" aria-live="polite" aria-atomic="true">
        <strong>{model.tip ? "Разбор" : textState.t(title())}{intro() && (model.current || lesson()) && <span class="intro-tip"> · {model.current ? textState.en ? "Why?" : "Почему?" : textState.en ? "Skip tips" : "Пропустить урок"} ›</span>}</strong>
        {_props.status ? <span>{_props.status}</span> : enabled() ? <Show keyed when={String(comment())}>{_key => <CoachLine text={comment()} animate={arcadeState.options.motion && !!(model.current || model.previous || model.tip)} />}</Show> : <span>{textState.en ? "Tips off" : "Подсказки выключены"}</span>}
        <Show keyed when={model.tip} fallback={
          <Show keyed when={model.current}>{advice => (
            <small>
              <span>{textState.t("Эквити")} <b>≈{percent(advice.equity)}</b></span>
              <span class="coach-context">{textState.en
                ? <> · {advice.facts.position} · {advice.facts.playersInHand - 1} {advice.facts.playersInHand === 2 ? "rival" : "rivals"}</>
                : advice.facts.potOdds != null && advice.facts.potOdds > 0
                  ? <> · Колл от <b>{percent(advice.facts.potOdds)}</b></>
                  : advice.draw ? <> · Ауты: <b>{advice.draw.outs}</b></> : <> · {advice.facts.playersInHand - 1} соп.</>}</span> ›
            </small>
          )}</Show>
        }>{tip => <small>Возможных ошибок: {tip.missed} из {tip.total}</small>}</Show>
      </span>
    </button>
    <button class="coach-voice" aria-label={textState.t("Голос тренера")} aria-pressed={speaking() ? "true" : "false"} title={textState.t(speaking() ? "Выключить голос" : "Включить голос")} onClick={() => {
      arcadeState.adjust(speaking() ? {
        mode: "off"
      } : {
        mode: "all",
        speech: arcadeState.options.mix.speech || 80
      }, !speaking());
    }}><CoachRadio /><Icon name={speaking() ? "sound" : "mute"} /></button>
    {!_props.status && <div class="coach-switches">
      <button class="switch" aria-label={textState.t("Подсказки")} aria-pressed={enabled() ? "true" : "false"} onClick={() => {
        if (_props.auto) _props.setAuto(false);
        if (model.room) setCoach()(!enabled());else setMode()(enabled() ? "quiz" : "coach");
      }}><span class="lever" />{textState.t("Совет")}</button>
      <button class="switch" disabled={!enabled()} aria-label={textState.t("Автоход")} aria-pressed={_props.auto ? "true" : "false"} onClick={() => _props.setAuto(!_props.auto)}><span class="lever" />{textState.t("Авто")}</button>
    </div>}
    <Show keyed when={detail() && model.current}>{current => <Popup menu title={model.text} close={() => setDetail(undefined)}>
      <div class="move-review">
        <Show when={model.room?.turnDeadline || detail() === "stopped"}>
          <strong role="status">
            {detail() === "stopped" ? textState.en ? "Auto off. Your turn" : "Авто выключено. Ваш ход" : textState.t("Ваш ход")}
            <Show keyed when={model.room?.turnDeadline}>{deadline => <Countdown deadline={deadline}/>}</Show>
          </strong>
        </Show>
        <p>{comment()}</p>
        <div class="rank-strip">
          <div>{textState.t("Эквити")}<strong>≈{percent(current.equity)}</strong></div>
          <div>{textState.t(current.facts.potOdds ? "Для колла" : "Чек")}<b>{current.facts.potOdds ? percent(current.facts.potOdds) : textState.t("Бесплатно")}</b></div>
        </div>
        {!!current.facts.potOdds && <p class="note">{textState.en ? <>Call {current.facts.toCall}. The threshold excludes future bets. Position and potential raises matter too.</> : <>Колл {current.facts.toCall}. Порог без будущих ставок. Позиция и возможные рейзы тоже влияют на решение.</>}</p>}
        {current.strategy && <p class="note">{textState.en ? current.facts.position : positions[current.facts.position]} · {current.strategy.depth} {textState.t("ББ")} · {textState.en ? "Raises" : "Рейзов"}: {current.strategy.raises}</p>}
        {current.draw && <p>{textState.t(current.draw.label)} · {textState.t("Ауты:")} {current.draw.outs} · {textState.en ? "By the river" : "К риверу"} ≈{current.draw.percent}%</p>}
        <Disclosure label={textState.t("Варианты")} icon="chart">
          <p>{textState.en ? current.strategy ? "Based on position, stacks and bets." : "Chip estimates exclude future bets." : current.strategy ? "С учётом позиции, стека и ставок." : "Оценка в фишках без будущих ставок."}</p>
          <dl class="tiers">{<For each={current.evs}>{entry => {
                const {
                  id,
                  ev
                } = entry;
                return <div class={id === current.decision.choice ? "selected-move" : ""}>
            <dt>{textState.en ? current.menu.find(option => option.id === id)?.label ?? id : actionTitle(current.menu.find(option => option.id === id)?.label ?? id)}</dt>
            <dd>{current.strategy ? id === current.decision.choice ? textState.en ? "Best" : "Совет" : textState.t((current.decision.probabilities[id] ?? 0) >= current.decision.confidence * .4 ? "Допустимо" : "Не советую") : ev.toLocaleString(textState.en ? "en-US" : "ru-RU", {
                      maximumFractionDigits: 1,
                      signDisplay: "exceptZero"
                    })}</dd>
          </div>;
              }}</For>}</dl>
          {personality() && <p>{textState.en ? rivals[personality()!].hintEn : rivals[personality()!].hint}</p>}
        </Disclosure>
        <Disclosure label={textState.t("Как считаем")} icon="info">
          <p>{textState.en ? "Equity is your average share of the pot at showdown. Opponents’ cards are unknown." : "Эквити показывает, какая доля банка в среднем достанется вам при вскрытии. Карты соперников неизвестны."}</p>
          {current.facts.potOdds != null && <p>{textState.t("Банк")} {current.facts.pot} · {textState.en ? "Break-even equity before future bets" : "Порог колла без дальнейших ставок"} {percent(current.facts.potOdds)}</p>}
          <small>{textState.t("Локальная модель")}</small>
        </Disclosure>
      </div>
    </Popup>}</Show>
  </div>;
}
