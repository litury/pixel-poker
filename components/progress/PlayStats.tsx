import { For } from "solid-js";
import { createSignal } from "solid-js";
import { useProgress } from "./useProgress";
import { useText } from "../locale";
import { Disclosure, Segments } from "../arcade";
import { playStyle, type Comparison, type Counts } from "@/lib/room/playStats";
type Style = NonNullable<ReturnType<typeof playStyle>>;
const icons = {
  guard: ["Осторожный", "Cautious", "M2 1h8v6H9v2H7v2H5V9H3V7H2zM4 3v3h1V3z"],
  bolt: ["Агрессивный", "Aggressive", "M6 0h4L7 5h4L3 12l2-5H1z"],
  fire: ["Активный", "Active", "M5 0h2v3h2v3h1V4h1v5H9v2H3V9H1V5h2v2h1V4h1z"],
  target: ["Избирательный", "Selective", "M3 1h6v2h2v6H9v2H3V9H1V3h2zM3 3v6h6V3zM5 5h2v2H5z"],
  balance: ["Сбалансированный", "Balanced", "M5 1h2v2h5v2h-1v2h1v2H8V7h1V5H7v5h2v1H3v-1h2V5H3v2h1v2H0V7h1V5H0V3h5z"]
};
function Badge(_props: {
  style: Style;
}) {
  const textState = useText();
  const icon = () => icons[_props.style];
  return <span class="play-style"><svg width="22" height="22" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d={icon()[2]} /></svg>{textState.en ? icon()[1] : icon()[0]}</span>;
}
export function PublicStyle(_props: {
  id: string;
}) {
  const model = {
    get report() {
      return report();
    },
    get stats() {
      return stats();
    }
  };
  const textState = useText();
  const report = useProgress<{
    style?: Style;
    stats?: Counts & {
      mode: string;
    };
  }>(() => ({
    publicStyle: _props.id
  }));
  const stats = () => model.report?.stats;
  return <Disclosure label={textState.en ? "Manual play" : "Игра вручную"} icon="chart">
    {model.stats ? <>
      <div class="public-style">{model.stats.mode === "quick" ? textState.en ? "Quick table" : "Быстрый стол" : textState.en ? "Duels" : "Дуэли"} · {model.stats.hands} {model.report?.style && <Badge style={model.report.style} />}</div>
      <dl class="progress-rows">{<For each={metrics}>{([key, label, english]) => <div>
        <dt>{textState.en ? english : label}</dt><dd>{key === "wins" && model.stats!.shows < 10 ? model.stats!.wins + "/" + model.stats!.shows : rate(model.stats, key)}</dd>
      </div>}</For>}</dl>
    </> : <p>{model.report === undefined ? "…" : model.report === null ? textState.en ? "Unavailable" : "Недоступно" : textState.en ? "Visible after 50 manual hands in one mode." : "Нужно 50 раздач вручную в одном режиме."}</p>}
  </Disclosure>;
}
const metrics = [["folds", "Пас до флопа", "Preflop fold"], ["entries", "Вход в банк", "Voluntary entry"], ["raises", "Рейз до флопа", "Preflop raise"], ["wins", "Взяли банк или долю на вскрытии", "Won or split at showdown"], ["steals", "Победы без вскрытия", "Uncontested wins"]] as const;
function rate(_stats: Counts | null | undefined, _key: typeof metrics[number][0]) {
  if (!_stats) return "…";
  const total = _key === "wins" ? _stats.shows : _stats.hands;
  return total >= 10 ? Math.round(_stats[_key] * 100 / total) + "%" : "…";
}
function ComparisonTable() {
  const model = {
    get data() {
      return data();
    },
    get table() {
      return table();
    },
    get mode() {
      return mode();
    },
    get row() {
      return row();
    }
  };
  const textState = useText();
  const data = useProgress<Comparison[]>(() => ({
    comparison: true
  }));
  const [table, choose] = createSignal(0);
  const [control, select] = createSignal(0);
  const mode = () => model.table ? "duel" : "quick";
  const row = () => model.data?.find(item => item.mode === model.mode && item.automatic === !!control());
  const style = () => !control() && model.row?.mine ? playStyle(model.row.mine, model.mode) : undefined;
  const contentView = () => {
    if (model.data === null) return <p role="alert">{textState.en ? "Stats unavailable" : "Статистика недоступна"}</p>;
    if (!model.data) return <p role="status">{textState.en ? "Loading…" : "Загрузка…"}</p>;
    return <div class="play-comparison">
    <Segments label={textState.en ? "Table" : "Стол"} labels={textState.en ? ["Quick table", "Duels"] : ["Быстрый стол", "Дуэли"]} index={model.table} select={choose} />
    <Segments label={textState.en ? "Controls" : "Управление"} labels={textState.en ? ["Manual", "Autoplay"] : ["Вручную", "Автоход"]} index={control()} select={select} />
    {style() && <Badge style={style()!} />}
    {!model.row ? <p role="status">{textState.en ? "No hands yet for this mode." : "В этом режиме пока нет раздач для сравнения."}</p> : <table><thead><tr><th>{textState.en ? "Hands" : "Раздачи"}</th><th>{textState.en ? "You" : "Вы"}</th><th>{textState.en ? "All" : "Все"}</th></tr></thead>
      <tbody><tr><td>{textState.en ? "Total" : "Всего"}</td><td>{model.row?.mine?.hands ?? 0}</td><td>{model.row?.everyone?.hands ?? "…"}</td></tr>
        {<For each={metrics}>{([key, label, english]) => <tr><td>{textState.en ? english : label}</td><td>{rate(model.row?.mine, key)}</td><td>{rate(model.row?.everyone, key)}</td></tr>}</For>}
      </tbody></table>}
    {!control() && !style() && <p>{textState.en ? "Play 50 manual hands to reveal your style." : "Стиль появится после 50 раздач вручную."}</p>}
    {model.row && <Disclosure label={textState.en ? "How it works" : "Как считаем"} icon="info">
      <p>{textState.en ? "Rates from 10 hands or showdowns. Global: 200 hands by 10 players. Bots and forced actions excluded." : "Проценты от 10 раздач или вскрытий. Для общего сравнения нужно 200 раздач и 10 игроков. Боты и вынужденные ходы не учитываются."}</p>
    </Disclosure>}
  </div>;
  };
  return <>{contentView()}</>;
}
export function PlayStats() {
  const [open, toggle] = createSignal(false);
  const textState = useText();
  return <Disclosure label={textState.en ? "Online play style" : "Стиль игры онлайн"} icon="chart" open={open()} onToggle={() => toggle(!open())}>
    {open() && <ComparisonTable />}
  </Disclosure>;
}
