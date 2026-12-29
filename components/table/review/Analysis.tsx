import { reviewMessages } from "./reviewMessages";
import {apiUrl} from "@/lib/platform";
import { untrack, For, createSignal, createMemo, Show, onCleanup } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import { useGame } from "@/store";
import type { DecisionRecord } from "@/lib/training/archive";
import { Disclosure, Icon, Popup, Segments } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { ShareCard } from "@/components/sharing";
import { Trend } from "@/components/progress";
import { actionTitle } from "../controls";
import { Results, streets } from "../board";
import { Alternatives, DecisionMetrics, Exercise } from "./ReviewTools";
import { Playback } from "./Playback";
import { combinationOf } from "../tools";
import { coachStatus } from "@/lib/coach/status";
import { useText } from "@/components/locale";
import { signed } from "@/lib/room/progress";
import { clearArchive, readArchive, type HandRecord } from "@/lib/training/archive";
const grades = {
  Best: "Точно",
  Good: "Хорошо",
  Questionable: "Спорно",
  Mistake: "Проверить"
};
const tone = (_value: number) => _value > 0 ? "profit" : _value < 0 ? "loss" : "flat";
const missed = (_record: DecisionRecord) => _record.grade === "Mistake" || _record.grade === "Questionable";
function TrainingReview(_props: {
  decisions: DecisionRecord[];
  start: (records: DecisionRecord[]) => void;
}) {
  const model = {
    get pending() {
      return pending();
    },
    get review() {
      return review();
    },
    get error() {
      return error();
    }
  };
  const [available, enable] = createSignal(false);
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  const [pending, wait] = createSignal(false);
  const [review, show] = createSignal("");
  const [error, warn] = createSignal("");
  watch(() => [], () => {
    void coachStatus().then(data => enable(data.review));
  });
  const mistakes = () => _props.decisions.filter(missed);
  const accurate = () => _props.decisions.length - mistakes().length;
  const recent = () => _props.decisions.slice(-12);
  const priority = () => recent().findLast(move => move.grade === "Mistake") ?? recent().findLast(missed);
  async function askAsync() {
    wait(true);
    warn("");
    try {
      const sample = _props.decisions.slice(-12).map(({
        street,
        chosen,
        coachChoice,
        equity,
        potOdds
      }) => ({
        street,
        chosen,
        coachChoice,
        equity,
        potOdds
      }));
      const language = textState.en ? "en" : "ru";
      const response = await fetch(apiUrl("/api/review"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          decisions: sample,
          language
        })
      });
      if (!response.ok) throw new Error();
      show((await response.json()).text);
    } catch {
      warn(textState.en ? "Review unavailable. Try again later." : "Разбор недоступен. Повторите позже.");
    } finally {
      wait(false);
    }
  }
  const contentView = () => {
    if (!_props.decisions.length) return <p class="history-empty">{copy().empty}</p>;
    return <>
    <div class="accuracy">
      <strong>{copy().accurate}</strong><b>{accurate()}/{_props.decisions.length}</b>
      <progress aria-label={copy().accurate} value={accurate()} max={_props.decisions.length} />
    </div>
    <section class="session-focus">
      <h3>{copy().recent} · {recent().length}</h3>
      <Show keyed when={priority()} fallback={<p>{copy().noIssues}</p>}>{move => <>
        <p>{textState.t(streets[move.street as keyof typeof streets])} · {move.position} · {copy().pot} {move.pot}</p>
        <p>{copy().you} {(textState.en ? move.chosenLabel : actionTitle(move.chosenLabel))} · {copy().coach} {(textState.en ? move.coachLabel : actionTitle(move.coachLabel))}</p>
        {move.reason && <p>{textState.t(move.reason)}</p>}
        <button class="small-link" onClick={() => _props.start([move])}>{copy().retry} <Icon name="arrow" /></button>
      </>}</Show>
    </section>
    {!!mistakes().length && <section><h3>{copy().review}</h3>
      {<For each={Object.entries(streets)}>{([street, label]) => {
            const group = mistakes().filter(record => record.street === street);
            return group.length ? <Show keyed when={String(street)}>{_key => <button class="fold-trigger" onClick={() => _props.start(group)}>
          <Icon name="cards" /><span>{textState.t(label)}</span><small>{group.length}</small><Icon name="arrow" />
        </button>}</Show> : null;
          }}</For>}
    </section>}
    <button class="key gold" onClick={() => _props.start(_props.decisions.slice().reverse())}>{copy().quiz}</button>
    {model.review ? <p>{model.review}</p> : available() && <button class="key" disabled={model.pending} onClick={askAsync}>{model.pending ? textState.en ? "Reviewing…" : "Разбираю…" : textState.en ? "DeepSeek review" : "Разбор DeepSeek"}</button>}
    {model.error && <small>{model.error}</small>}
  </>;
  };
  return <>{contentView()}</>;
}
export function Archive(_props: {
  close: () => void;
}) {
  const model = {
    get selected() {
      return selected();
    }
  };
  const [records, update] = createSignal([readArchive("solo"), readArchive("room")]);
  const close=()=>_props.close();
  window.addEventListener("pixel-owner-changed",close);
  onCleanup(()=>window.removeEventListener("pixel-owner-changed",close));
  const [selected, choose] = createSignal(untrack(() => !records()[0].length && records()[1].length ? 1 : 0));
  function clear() {
    if (!clearArchive(model.selected ? "room" : "solo")) return false;
    update(records().map((hands, index) => index === model.selected ? [] : hands));
    return true;
  }
  return <Show keyed when={String(model.selected)}>{_key => <Analysis close={_props.close} archive={{
      records: records()[model.selected],
      index: model.selected,
      choose,
      clear
    }} />}</Show>;
}
export default function Analysis(_props: {
  close: () => void;
  archive?: {
    records: HandRecord[];
    index: number;
    choose: (index: number) => void;
    clear: () => boolean;
  };
}) {
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  const model = {
    get history() {
      return history();
    },
    get tab() {
      return tab();
    },
    get hand() {
      return hand();
    },
    get detail() {
      return detail();
    },
    get net() {
      return net();
    }
  };
  const [confirm, ask] = createSignal(false);
  const [failed, report] = createSignal(false);
  const current = createMemo(() => useGame(state => state.history));
  const history = () => _props.archive?.records ?? current();
  const solo = createMemo(() => useGame(state => state.kind === "solo" && !_props.archive));
  const [tab, select] = createSignal(0);
  const [hand, inspect] = createSignal<ReturnType<typeof history>[number]>();
  const [quiz, start] = createSignal<DecisionRecord[]>();
  const root = reference<HTMLDivElement>(null);
  const scroll = reference(0);
  const source = reference<string>("");
  const detail = () => !!(model.hand || quiz());
  watch(() => [model.detail, model.tab], () => {
    const dialog = root.current?.closest("dialog");
    if (!dialog) return;
    dialog.scrollTop = model.detail ? 0 : scroll.current;
    if (model.detail) dialog.querySelector<HTMLButtonElement>(".panel-back")?.focus({
      preventScroll: true
    });else if (source.current) {
      Array.from(dialog.querySelectorAll("button")).find(button => button.dataset.hand === source.current || button.textContent === source.current)?.focus({
        preventScroll: true
      });
      source.current = "";
    }
  });
  const trend = () => model.history.reduce((values, entry) => {
    values.push(values.at(-1)! + entry.net);
    return values;
  }, [0]);
  const net = () => trend().at(-1)!;
  const manual = () => model.history.flatMap(record => record.decisions.filter(decision => !decision.automatic));
  const back = () => {
    inspect(undefined);
    start(undefined);
  };
  return <Popup menu title={model.hand ? copy().hand + model.hand.hand : quiz() ? copy().training : copy().history} close={_props.close} back={model.detail ? back : undefined}>
    <div class="hand-history" ref={_element => {
      root.current = _element;
    }} onClick={event => {
      if (model.detail) return;
      const button = (event.target as Element).closest("button");
      if (!button || button.closest(".segments")) return;
      scroll.current = event.currentTarget.closest("dialog")?.scrollTop ?? 0;
      source.current = button.dataset.hand ?? button.textContent ?? "";
    }}>
      {!model.detail && _props.archive && <Segments label={copy().mode} labels={[copy().solo, copy().online]} index={_props.archive.index} select={_props.archive.choose} />}
      {!model.detail && solo() && <Segments label={copy().history} labels={[copy().hands, copy().training]} index={model.tab} select={index => {
        scroll.current = 0;
        select(index);
      }} />}
      {quiz() ? <Exercise records={quiz()!} close={_props.close} archive={!!_props.archive} /> : model.hand ? <div class="history-screen">
        <div class="hand-score"><MyAvatar /><span>{textState.t(model.hand.replay.outcome)}</span><strong class={tone(model.hand.net)}>{signed(model.hand.net)}</strong><span class="chip" /></div>
        <Playback data={model.hand.replay} />
        <Results replay={model.hand.replay} />
        {model.hand.net > 0 && model.hand.replay.outcome === "Победа" && <ShareCard
          title={model.hand.replay.board.length === 5 && model.hand.replay.hole.length === 2 && Object.keys(model.hand.replay.shown ?? {}).length > 0
            ? textState.t(combinationOf([...model.hand.replay.hole,...model.hand.replay.board]).name) : textState.t("Победа")}
          detail={signed(model.hand.net) + copy().chips} path="/" />}
        {(_props.archive ? _props.archive.index === 0 : solo()) && model.hand.replay.outcome === "Пас" && model.hand.replay.board.length === 5 && model.hand.replay.moves.some(move => move.type === "fold" && move.street !== "river" && model.hand?.replay.names?.[move.playerId] === "Вы") && <div class="fold-review"><strong>{copy().river} {textState.t(combinationOf([...model.hand.replay.hole, ...model.hand.replay.board]).name)}</strong>
            <p>{copy().later}</p></div>}
        {!!model.hand.decisions.length && <section><h3>{copy().decisions}</h3>
          {<For each={model.hand.decisions}>{decision => <Disclosure icon={missed(decision) ? "info" : "check"} label={textState.t(streets[decision.street as keyof typeof streets])} count={(textState.en ? decision.chosenLabel : actionTitle(decision.chosenLabel))}>
            <strong class={missed(decision) ? "loss" : "profit"}>{decision.automatic ? copy().auto : textState.t(grades[decision.grade])}</strong>
            <DecisionMetrics record={decision} label={decision.chosenLabel} />
            {decision.reason && <p>{textState.t(decision.reason)}</p>}
            <Alternatives record={decision} />
          </Disclosure>}</For>}
        </section>}
      </div> : model.tab ? <div class="history-screen"><TrainingReview decisions={manual()} start={start} /></div> : <div class="history-screen">
        <div class="rank-strip">
          <MyAvatar />
          <div>{copy().hands}<strong>{model.history.length}</strong></div>
          <div>{copy().wins}<strong>{model.history.filter(record => record.replay.outcome === "Победа").length}</strong></div>
          <div>{copy().net}<strong class={tone(model.net)}>{signed(model.net)}</strong></div>
        </div>
        {!!model.history.length && <div class="session-trend">
          <div><span>{copy().folds} <b>{model.history.filter(entry => entry.replay.outcome === "Пас").length}</b></span>
            <span>{copy().showdowns} <b>{model.history.filter(entry => entry.replay.outcome !== "Пас" && Object.keys(entry.replay.shown ?? {}).length > 0).length}</b></span></div>
          {model.history.length > 1 && <Trend values={trend()} />}
        </div>}
        {!model.history.length && <p class="history-empty">{copy().emptyHands}</p>}
        {_props.archive && manual().length > 0 && <button class="key gold" onClick={() => start(manual().slice().reverse())}>{copy().quiz} · {manual().length}</button>}
        {_props.archive ? <small>{copy().device}</small> : model.history.length === 50 && <small>{copy().last}</small>}
        <div>{<For each={model.history.slice().reverse()}>{(record, index) => <button class="history-row" data-hand={model.history.length - index()} onClick={() => inspect(record)}>
          <small>№{record.hand}</small>
          <span>{<For each={record.replay.hole}>{card => <PlayingCard card={card} />}</For>}</span>
          <span>{textState.t(record.replay.outcome)}</span>
          <b class={tone(record.net)}>{signed(record.net)}</b><Icon name="arrow" />
        </button>}</For>}</div>
        {_props.archive && model.history.length > 0 && (confirm() ? <div class="paired-actions">
          <button class="key" onClick={() => ask(false)}>{copy().cancel}</button>
          <button class="key red" onClick={() => {
            report(!_props.archive?.clear());
            ask(false);
          }}>{copy().delete} {model.history.length}</button>
        </div> : <button class="small-link" onClick={() => ask(true)}>{copy().clear}</button>)}
        {failed() && <small role="alert">{copy().failed}</small>}
      </div>}
    </div>
  </Popup>;
}
