import { reviewMessages } from "./reviewMessages";
import { useText } from "@/components/locale";
import { untrack, For, createSignal, Show } from "solid-js";
import type { DecisionRecord } from "@/lib/training/archive";
import { PlayingCard } from "@/components/cards";
import { Icon, Disclosure } from "@/components/arcade";
import { cards } from "@/lib/poker/cards";
import { positions } from "@/lib/coach/preflop";
import { decisionGrade, grade } from "@/lib/coach/analysis";
import { actionTitle } from "../controls";
import { stages } from "../tools";
import { percent } from "@/lib/room/progress";
export function Faces(_props: {
  hole: number[];
  board: number[];
}) {
  return <div class="review-cards">
    <div>{<For each={_props.hole}>{card => <PlayingCard card={card} />}</For>}</div>
    <div>{<For each={_props.board}>{card => <PlayingCard card={card} />}</For>}</div>
  </div>;
}
export function Alternatives(_props: {
  record: DecisionRecord;
}) {
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  return <dl class="tiers">{<For each={_props.record.options}>{option => {
        const best = option.id === _props.record.coachChoice;
        const acceptable = grade(_props.record.probabilities, option.id);
        return <Show keyed when={String(option.id)}>{_key => <div class={best ? "selected-move" : ""}>
      <dt>{(textState.en ? option.label : actionTitle(option.label))}</dt>
      <dd>{option.ev != null ? option.ev.toLocaleString(textState.en ? "en-US" : "ru-RU", {
                maximumFractionDigits: 1,
                signDisplay: "exceptZero"
              }) + copy().unit : best ? copy().advice : ["Best", "Good"].includes(acceptable) ? copy().acceptable : copy().avoid}</dd>
    </div>}</Show>;
      }}</For>}</dl>;
}
type Choice = DecisionRecord["chosen"];
export function DecisionMetrics(_props: {
  record: DecisionRecord;
  label: string;
}) {
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  return <dl class="metric-row">
    <div><dt>{copy().move}</dt><dd>{(textState.en ? _props.label : actionTitle(_props.label))}</dd></div>
    <div><dt>{copy().advice}</dt><dd class="profit">{(textState.en ? _props.record.coachLabel : actionTitle(_props.record.coachLabel))}</dd></div>
    <div><dt>{copy().equity}</dt><dd>≈{percent(_props.record.equity)}</dd></div>
  </dl>;
}
function compare(_record: DecisionRecord, _answer: Choice, _text: ReturnType<typeof useText>) {
  const textState = _text;
  const copy = () => textState.messages(reviewMessages);
  const selected = _record.options.find(option => option.id === _answer)!;
  const advice = _record.options.find(option => option.id === _record.coachChoice);
  const gap = selected.ev != null && advice?.ev != null ? advice.ev - selected.ev : null;
  const exact = _answer === _record.coachChoice;
  const acceptable = ["Best", "Good"].includes(decisionGrade(_record.options, _record.pot, _record.probabilities, _record.coachChoice, _answer));
  const difference = gap == null ? "" : Math.abs(gap).toLocaleString(textState.en ? "en-US" : "ru-RU", {
    maximumFractionDigits: 1
  });
  const note = gap == null ? _record.reason && textState.t(_record.reason) : exact ? null : Math.abs(gap) < .05 ? copy().close : (gap > 0 ? copy().advice : copy().move) + copy().better + difference + copy().unit;
  return {
    selected,
    good: exact || acceptable,
    label: exact ? copy().exact : acceptable ? copy().acceptable : copy().improve,
    note
  };
}
export function Exercise(_props: {
  records: DecisionRecord[];
  close: () => void;
  archive: boolean;
}) {
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  const model = {
    get answer() {
      return answer();
    },
    get record() {
      return record();
    }
  };
  const [round, reset] = createSignal(untrack(() => _props.records));
  const [answers, save] = createSignal<Choice[]>([]);
  const [answer, choose] = createSignal<Choice>();
  const [sizing, raise] = createSignal(false);
  const index = () => answers().length;
  const record = () => round()[index()];
  const contentView = () => {
    const panelState = {
      get result() {
        return result();
      }
    };
    if (!model.record) {
      const missed = round().filter((entry, position) => !compare(entry, answers()[position], textState).good);
      return <div class="history-screen quiz-end">
      <strong role="status">{copy().finished}</strong>
      <b>{round().length - missed.length} {copy().of} {round().length}</b>
      <small>{copy().good}</small>
      {<For each={Object.entries(stages)}>{([street, label]) => {
            const total = round().filter(entry => entry.street === street).length;
            if (!total) return null;
            const errors = missed.filter(entry => entry.street === street).length;
            return <Show keyed when={String(street)}>{_key => <div class="decision-grade">{textState.t(label)}<b>{total - errors}/{total}</b></div>}</Show>;
          }}</For>}
      {!!missed.length && <button class="key gold" onClick={() => {
          reset(missed);
          save([]);
        }}>{copy().mistakes} · {missed.length}</button>}
      <button class="key mint" onClick={() => _props.close()}>{_props.archive ? copy().done : copy().back}</button>
    </div>;
    }
    const sizes = () => model.record.options.filter(option => option.id.startsWith("raise") || option.id === "all_in");
    const basic = () => model.record.options.filter(option => !sizes().includes(option));
    const result = () => model.answer && compare(model.record, model.answer, textState);
    return <Show keyed when={String(index())}>{_key => <div class="history-screen quiz">
    <div class="accuracy"><strong>{textState.t(stages[model.record.street as keyof typeof stages])}</strong><small>{index() + 1} {copy().of} {round().length}</small>
      <progress aria-label={copy().task} max={round().length} value={index() + 1} />
    </div>
    <div class="playback exercise">
      <Faces hole={cards(model.record.hole)} board={cards(model.record.board)} />
      <div class="spot-meta"><span>{textState.en ? model.record.position : positions[model.record.position]}</span><b>{copy().pot} {model.record.pot}</b><span>{!model.record.potOdds ? copy().check : copy().call + Math.round(model.record.pot * model.record.potOdds / (1 - model.record.potOdds))}</span></div>
    </div>
    {model.answer && panelState.result ? <div class="quiz-feedback">
      <strong class={panelState.result.good ? "profit" : "retry"} role="status">{panelState.result.label}</strong>
      <DecisionMetrics record={model.record} label={panelState.result.selected.label} />
      {panelState.result.note && <p>{panelState.result.note}</p>}
      <Disclosure label={copy().compare} icon="chart"><Alternatives record={model.record} /></Disclosure>
      <button class="key mint" onClick={() => {
            if (model.answer) save([...answers(), model.answer]);
            choose(undefined);
            raise(false);
          }}>{index() + 1 === round().length ? copy().summary : copy().next}</button>
    </div> : <div class="quiz-actions">
      {sizing() && <button class="square" aria-label={copy().actions} onClick={() => raise(false)}><Icon name="back" /></button>}
      {<For each={sizing() ? sizes() : basic()}>{option => <button class={"key " + (option.id === "fold" || option.id === "all_in" ? "red" : sizing() ? "gold" : "mint")} onClick={() => choose(option.id)}>
        {sizing() && option.id !== "all_in" ? option.label.split(" ").at(-1) : (textState.en ? option.label : actionTitle(option.label))}
      </button>}</For>}
      {!sizing() && sizes().length > 0 && <button class="key gold" onClick={() => sizes().length === 1 ? choose(sizes()[0].id) : raise(true)}>{sizes().length === 1 ? (textState.en ? sizes()[0].label : actionTitle(sizes()[0].label)) : sizes()[0].label.startsWith("Bet") ? copy().bet : copy().raise}</button>}
    </div>}
  </div>}</Show>;
  };
  return <>{contentView()}</>;
}
