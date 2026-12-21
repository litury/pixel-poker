import { untrack, For, createSignal, createMemo, Show } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import { useGame } from "@/store";
import type { DecisionRecord } from "@/lib/training/archive";
import { Disclosure, Icon, Popup, Segments } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { Trend, plusRequest } from "@/components/progress";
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
const tone = (value: number) => value > 0 ? "profit" : value < 0 ? "loss" : "flat";
const missed = (record: DecisionRecord) => record.grade === "Mistake" || record.grade === "Questionable";
function TrainingReview(_props: {
  decisions: DecisionRecord[];
  start: (records: DecisionRecord[]) => void;
}) {
  const model = {
    get access() {
      return access();
    },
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
  const [remaining, setRemaining] = createSignal<number>();
  const [access, setAccess] = createSignal<"demo" | "plus" | "owner">("owner");
  const [pending, wait] = createSignal(false);
  const [review, show] = createSignal("");
  const [error, warn] = createSignal("");
  watch(() => [], () => {
    void plusRequest({
      action: "status"
    }).then(status => {
      if (!status.until || !status.reviews) return;
      setAccess(status.sandbox ? "demo" : "plus");
      setRemaining(status.remaining);
      enable(true);
    }).catch(() => {}).finally(() => void coachStatus().then(data => {
      if (data.review) enable(true);
    }));
  });
  const mistakes = () => _props.decisions.filter(missed);
  const accurate = () => _props.decisions.length - mistakes().length;
  const recent = () => _props.decisions.slice(-12);
  const priority = () => recent().findLast(move => move.grade === "Mistake") ?? recent().findLast(missed);
  async function ask() {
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
      if (model.access !== "owner") {
        const result = await plusRequest<{
          text: string;
        }>({
          action: "review",
          decisions: sample,
          language
        });
        show(result.text);
        return;
      }
      const response = await fetch("/api/review", {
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
    } catch (error) {
      if (error instanceof Error && error.message === "429") setRemaining(0);else warn(textState.en ? "Review unavailable. Try again later." : "Разбор недоступен. Повторите позже.");
    } finally {
      if (model.access !== "owner") void plusRequest({
        action: "status"
      }).then(status => setRemaining(status.remaining)).catch(() => {});
      wait(false);
    }
  }
  const contentView = () => {
    if (!_props.decisions.length) return <p class="history-empty">Здесь появятся ходы с оценкой тренера.</p>;
    return <>
    <div class="accuracy">
      <strong>Удачные ходы</strong><b>{accurate()}/{_props.decisions.length}</b>
      <progress aria-label="Удачные ходы" value={accurate()} max={_props.decisions.length} />
    </div>
    <section class="session-focus">
      <h3>Последние решения · {recent().length}</h3>
      {priority() ? <><p>{streets[priority()!.street as keyof typeof streets]} · {priority()!.position} · Банк {priority()!.pot}</p>
        <p>Вы: {actionTitle(priority()!.chosenLabel)} · Тренер: {actionTitle(priority()!.coachLabel)}</p>
        {priority()!.reason && <p>{priority()!.reason}</p>}
        <button class="small-link" onClick={() => _props.start([priority()!])}>Повторить этот ход <Icon name="arrow" /></button>
      </> : <p>В последних решениях тренер не нашёл спорных ходов.</p>}
    </section>
    {!!mistakes().length && <section><h3>Стоит повторить</h3>
      {<For each={Object.entries(streets)}>{([street, label]) => {
            const group = mistakes().filter(record => record.street === street);
            return group.length ? <Show keyed when={String(street)}>{_key => <button class="fold-trigger" onClick={() => _props.start(group)}>
          <Icon name="cards" /><span>{label}</span><small>{group.length}</small><Icon name="arrow" />
        </button>}</Show> : null;
          }}</For>}
    </section>}
    <button class="key gold" onClick={() => _props.start(_props.decisions.slice().reverse())}>Проверить себя</button>
    {remaining() != null && <small>{textState.en ? "Reviews left: " : "Осталось разборов: "}{remaining()} · {textState.en ? "Resets" : "Обновление"} 00:00 UTC</small>}
    {model.review ? <p>{model.review}</p> : available() && <button class="key" disabled={model.pending || remaining() === 0} onClick={ask}>{model.pending ? textState.en ? "Reviewing…" : "Разбираю…" : model.access === "demo" ? textState.en ? "Demo review" : "Тестовый разбор" : textState.en ? "DeepSeek review" : "Разбор DeepSeek"}</button>}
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
  const [records, update] = createSignal((() => [readArchive("solo"), readArchive("room")])());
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
  return <Popup menu title={model.hand ? "Раздача №" + model.hand.hand : quiz() ? "Тренировка" : "История"} close={_props.close} back={model.detail ? back : undefined}>
    <div class="hand-history" ref={_element => {
      root.current = _element;
    }} on:click={event => {
      if (model.detail) return;
      const button = (event.target as Element).closest("button");
      if (!button || button.closest(".segments")) return;
      scroll.current = event.currentTarget.closest("dialog")?.scrollTop ?? 0;
      source.current = button.dataset.hand ?? button.textContent ?? "";
    }}>
      {!model.detail && _props.archive && <Segments label="Режим" labels={["С ботами", "Онлайн"]} index={_props.archive.index} select={_props.archive.choose} />}
      {!model.detail && solo() && <Segments label="История" labels={["Раздачи", "Тренировка"]} index={model.tab} select={index => {
        scroll.current = 0;
        select(index);
      }} />}
      {quiz() ? <Exercise records={quiz()!} close={_props.close} archive={!!_props.archive} /> : model.hand ? <div class="history-screen">
        <div class="hand-score"><MyAvatar /><span>{model.hand.replay.outcome}</span><strong class={tone(model.hand.net)}>{signed(model.hand.net)}</strong><span class="chip" /></div>
        <Playback data={model.hand.replay} />
        <Results replay={model.hand.replay} />
        {(_props.archive ? _props.archive.index === 0 : solo()) && model.hand.replay.outcome === "Пас" && model.hand.replay.board.length === 5 && model.hand.replay.moves.some(move => move.type === "fold" && move.street !== "river" && model.hand?.replay.names?.[move.playerId] === "Вы") && <div class="fold-review"><strong>К риверу: {combinationOf([...model.hand.replay.hole, ...model.hand.replay.board]).name}</strong>
            <p>Эти карты открылись позже. Оценивайте пас по тому, что знали в момент хода.</p></div>}
        {!!model.hand.decisions.length && <section><h3>Ваши решения</h3>
          {<For each={model.hand.decisions}>{decision => <Disclosure icon={missed(decision) ? "info" : "check"} label={streets[decision.street as keyof typeof streets]} count={actionTitle(decision.chosenLabel)}>
            <strong class={missed(decision) ? "loss" : "profit"}>{decision.automatic ? "Автоход" : grades[decision.grade]}</strong>
            <DecisionMetrics record={decision} label={decision.chosenLabel} />
            {decision.reason && <p>{decision.reason}</p>}
            <Alternatives record={decision} />
          </Disclosure>}</For>}
        </section>}
      </div> : model.tab ? <div class="history-screen"><TrainingReview decisions={manual()} start={start} /></div> : <div class="history-screen">
        <div class="rank-strip">
          <MyAvatar />
          <div>Раздачи<strong>{model.history.length}</strong></div>
          <div>Победы<strong>{model.history.filter(record => record.replay.outcome === "Победа").length}</strong></div>
          <div>Итог<strong class={tone(model.net)}>{signed(model.net)}</strong></div>
        </div>
        {!!model.history.length && <div class="session-trend">
          <div><span>Пас <b>{model.history.filter(entry => entry.replay.outcome === "Пас").length}</b></span>
            <span>Вскрытия <b>{model.history.filter(entry => entry.replay.outcome !== "Пас" && Object.keys(entry.replay.shown ?? {}).length > 0).length}</b></span></div>
          {model.history.length > 1 && <Trend values={trend()} />}
        </div>}
        {!model.history.length && <p class="history-empty">Здесь появятся завершённые раздачи.</p>}
        {_props.archive && manual().length > 0 && <button class="key gold" onClick={() => start(manual().slice().reverse())}>Проверить себя · {manual().length}</button>}
        {_props.archive ? <small>До 50 раздач на этом устройстве</small> : model.history.length === 50 && <small>Статистика за последние 50 раздач</small>}
        <div>{<For each={model.history.slice().reverse()}>{(record, index) => <button class="history-row" data-hand={model.history.length - index()} onClick={() => inspect(record)}>
          <small>№{record.hand}</small>
          <span>{<For each={record.replay.hole}>{card => <PlayingCard card={card} />}</For>}</span>
          <span>{record.replay.outcome}</span>
          <b class={tone(record.net)}>{signed(record.net)}</b><Icon name="arrow" />
        </button>}</For>}</div>
        {_props.archive && model.history.length > 0 && (confirm() ? <div class="paired-actions">
          <button class="key" onClick={() => ask(false)}>Отмена</button>
          <button class="key red" onClick={() => {
            report(!_props.archive?.clear());
            ask(false);
          }}>Удалить {model.history.length}</button>
        </div> : <button class="small-link" onClick={() => ask(true)}>Очистить этот раздел</button>)}
        {failed() && <small role="alert">Не удалось очистить историю</small>}
      </div>}
    </div>
  </Popup>;
}
