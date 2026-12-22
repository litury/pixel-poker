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
  return <dl class="tiers">{<For each={_props.record.options}>{option => {
        const best = option.id === _props.record.coachChoice;
        const acceptable = grade(_props.record.probabilities, option.id);
        return <Show keyed when={String(option.id)}>{_key => <div class={best ? "selected-move" : ""}>
      <dt>{actionTitle(option.label)}</dt>
      <dd>{option.ev != null ? option.ev.toLocaleString("ru-RU", {
                maximumFractionDigits: 1,
                signDisplay: "exceptZero"
              }) + " фиш." : best ? "Совет" : ["Best", "Good"].includes(acceptable) ? "Допустимо" : "Не советую"}</dd>
    </div>}</Show>;
      }}</For>}</dl>;
}
type Choice = DecisionRecord["chosen"];
export function DecisionMetrics(_props: {
  record: DecisionRecord;
  label: string;
}) {
  return <dl class="metric-row">
    <div><dt>Ваш ход</dt><dd>{actionTitle(_props.label)}</dd></div>
    <div><dt>Совет</dt><dd class="profit">{actionTitle(_props.record.coachLabel)}</dd></div>
    <div><dt>Эквити</dt><dd>≈{percent(_props.record.equity)}</dd></div>
  </dl>;
}
function compare(_record: DecisionRecord, _answer: Choice) {
  const selected = _record.options.find(option => option.id === _answer)!;
  const advice = _record.options.find(option => option.id === _record.coachChoice);
  const gap = selected.ev != null && advice?.ev != null ? advice.ev - selected.ev : null;
  const exact = _answer === _record.coachChoice;
  const acceptable = ["Best", "Good"].includes(decisionGrade(_record.options, _record.pot, _record.probabilities, _record.coachChoice, _answer));
  const difference = gap == null ? "" : Math.abs(gap).toLocaleString("ru-RU", {
    maximumFractionDigits: 1
  });
  const note = gap == null ? _record.reason : exact ? null : Math.abs(gap) < .05 ? "Оба хода почти равноценны." : (gap > 0 ? "Совет" : "Ваш ход") + " выгоднее примерно на " + difference + " фиш.";
  return {
    selected,
    good: exact || acceptable,
    label: exact ? "Точно" : acceptable ? "Допустимо" : "Можно лучше",
    note
  };
}
export function Exercise(_props: {
  records: DecisionRecord[];
  close: () => void;
  archive: boolean;
}) {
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
      const missed = round().filter((entry, position) => !compare(entry, answers()[position]).good);
      return <div class="history-screen quiz-end">
      <strong role="status">Тренировка завершена</strong>
      <b>{round().length - missed.length} из {round().length}</b>
      <small>Удачные решения</small>
      {<For each={Object.entries(stages)}>{([street, label]) => {
            const total = round().filter(entry => entry.street === street).length;
            if (!total) return null;
            const errors = missed.filter(entry => entry.street === street).length;
            return <Show keyed when={String(street)}>{_key => <div class="decision-grade">{label}<b>{total - errors}/{total}</b></div>}</Show>;
          }}</For>}
      {!!missed.length && <button class="key gold" onClick={() => {
          reset(missed);
          save([]);
        }}>Повторить ошибки · {missed.length}</button>}
      <button class="key mint" onClick={() => _props.close()}>{_props.archive ? "Готово" : "За стол"}</button>
    </div>;
    }
    const sizes = () => model.record.options.filter(option => option.id.startsWith("raise") || option.id === "all_in");
    const basic = () => model.record.options.filter(option => !sizes().includes(option));
    const result = () => model.answer && compare(model.record, model.answer);
    return <Show keyed when={String(index())}>{_key => <div class="history-screen quiz">
    <div class="accuracy"><strong>{stages[model.record.street as keyof typeof stages]}</strong><small>{index() + 1} из {round().length}</small>
      <progress aria-label="Задание" max={round().length} value={index() + 1} />
    </div>
    <div class="playback exercise">
      <Faces hole={cards(model.record.hole)} board={cards(model.record.board)} />
      <div class="spot-meta"><span>{positions[model.record.position]}</span><b>Банк {model.record.pot}</b><span>{!model.record.potOdds ? "Чек" : "Колл " + Math.round(model.record.pot * model.record.potOdds / (1 - model.record.potOdds))}</span></div>
    </div>
    {model.answer && panelState.result ? <div class="quiz-feedback">
      <strong class={panelState.result.good ? "profit" : "retry"} role="status">{panelState.result.label}</strong>
      <DecisionMetrics record={model.record} label={panelState.result.selected.label} />
      {panelState.result.note && <p>{panelState.result.note}</p>}
      <Disclosure label="Сравнить ходы" icon="chart"><Alternatives record={model.record} /></Disclosure>
      <button class="key mint" onClick={() => {
            if (model.answer) save([...answers(), model.answer]);
            choose(undefined);
            raise(false);
          }}>{index() + 1 === round().length ? "Итоги" : "Далее"}</button>
    </div> : <div class="quiz-actions">
      {sizing() && <button class="square" aria-label="К действиям" onClick={() => raise(false)}><Icon name="back" /></button>}
      {<For each={sizing() ? sizes() : basic()}>{option => <button class={"key " + (option.id === "fold" || option.id === "all_in" ? "red" : sizing() ? "gold" : "mint")} onClick={() => choose(option.id)}>
        {sizing() && option.id !== "all_in" ? option.label.split(" ").at(-1) : actionTitle(option.label)}
      </button>}</For>}
      {!sizing() && sizes().length > 0 && <button class="key gold" onClick={() => sizes().length === 1 ? choose(sizes()[0].id) : raise(true)}>{sizes().length === 1 ? actionTitle(sizes()[0].label) : sizes()[0].label.startsWith("Bet") ? "Ставка" : "Рейз"}</button>}
    </div>}
  </div>}</Show>;
  };
  return <>{contentView()}</>;
}
