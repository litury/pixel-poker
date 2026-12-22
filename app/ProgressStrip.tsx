import { For } from "solid-js";
import { createSignal } from "solid-js";
import { Disclosure, Icon, Popup, Segments } from "@/components/arcade";
import { useText } from "@/components/locale";
import { usePlayerSummary, Trend } from "@/components/progress";
import { chips, DAILY_CHIPS, DAILY_REFILLS, deepTable, INITIAL_CHIPS, signed } from "@/lib/room/progress";
import { START_STACK } from "@/lib/room/protocol";
import { count } from "@/lib/analytics";
export function ProgressStrip() {
  const summary = usePlayerSummary();
  return <BalanceStrip progress={summary()} />;
}
export function BalanceStrip(_props: {
  progress: ReturnType<ReturnType<typeof usePlayerSummary>>;
}) {
  const model = {
    get wallet() {
      return wallet();
    },
    get tab() {
      return tab();
    },
    get stats() {
      return stats();
    }
  };
  const textState = useText();
  const wallet = () => _props.progress?.wallet;
  const labels = () => textState.en ? {
    start: "Starting balance",
    duel: "Ranked duel",
    manual: "Hand",
    auto: "Autoplay",
    daily: "Daily bonus",
    refill: "Refill",
    carry: "Carryover"
  } : {
    start: "Старт",
    duel: "Дуэль",
    manual: "Раздача",
    auto: "Автоход",
    daily: "Бонус дня",
    refill: "Пополнение",
    carry: "Перенос со стола"
  };
  const [open, setOpen] = createSignal(false);
  const [tab, select] = createSignal(0);
  const stats = () => model.tab ? _props.progress?.auto : _props.progress?.manual;
  const title = () => textState.en ? "My chips" : "Мои фишки";
  return <>
    <div class="progress-strip">
      {_props.progress !== undefined && !model.wallet ? <span>{textState.t("Техасский холдем")}</span> : <button disabled={!_props.progress} aria-label={title()} onClick={() => {
        select(0);
        setOpen(true);
        count("progress_open");
      }}><span class="chip" /><b>{model.wallet ? chips(model.wallet.balance) : "…"}</b></button>}
      <a href="/ranking"><Icon name="trophy" />{_props.progress ? _props.progress.rating + " Elo" : _props.progress === null ? textState.t("Рейтинг") : "…"}</a>
    </div>
    {open() && model.stats && model.wallet && <Popup menu title={title()} close={() => setOpen(false)}>
      <div class="progress-total">
        <strong><span class="chip" />{chips(model.wallet.balance)}</strong>
        {!!model.wallet.reserved && <small>{textState.en ? "At table or in queue: " : "За столом или в поиске: "}{chips(model.wallet.reserved)}</small>}
        <small>{textState.en ? "Refills left today: " : "Осталось пополнений: "}{model.wallet.refills}/{DAILY_REFILLS}</small>
        <span>{textState.en ? "Today" : "Сегодня"} · UTC · {signed(model.wallet.today)}</span>
        <small>{textState.en ? "Play" : "Игра"} {signed(model.wallet.played)} · {textState.en ? "Credits" : "Начисления"} {signed(model.wallet.today - model.wallet.played)}</small>
      </div>
      <dl class="progress-rows">
        <div><dt>{textState.en ? "Peak balance" : "Максимум фишек"}</dt><dd>{chips(model.wallet.peak)}</dd></div>
        <div><dt>{textState.en ? "Largest win pot" : "Рекорд банка"}</dt><dd>{model.wallet.biggestPot ? chips(model.wallet.biggestPot) : textState.en ? "None yet" : "Пока нет"}</dd></div>
      </dl>
      {model.wallet.balance >= deepTable.unlock ? <a class="key gold" href="/room/QUICK-DEEP">
        {textState.en ? "Table" : "Стол"} 2/5 · {deepTable.stack} <span class="chip" />
      </a> : <small>{textState.en ? "Table 2/5 unlocks at " : "Стол 2/5 от "}{chips(deepTable.unlock)} <span class="chip" /></small>}
      <Disclosure label={textState.en ? "How it works" : "Как считаем"} icon="info">
        <p>{textState.en ? "Pot record includes shared pots at their full size." : "Рекорд банка учитывает весь выигранный банк, даже если вы разделили его с соперником."}</p>
        <p>{textState.en ? `Start with ${INITIAL_CHIPS}. Table chips are part of your balance. Standard: ${START_STACK}. Table 2/5: ${deepTable.stack}.` : `На старте ${INITIAL_CHIPS}. На обычный стол берём ${START_STACK}, на стол 2/5 берём ${deepTable.stack}. Они остаются частью баланса.`}</p>
        <p>{textState.en ? "Quick tables and ranked duels count, including autoplay. Practice and friendly games are free." : "Баланс меняют быстрые столы и рейтинговые дуэли, включая автоход. Тренировка и игры с друзьями бесплатны."}</p>
        <p>{textState.en ? `First game each new UTC day: +${DAILY_CHIPS}. Below ${START_STACK}, we top up to ${START_STACK} twice a day.` : `За первую игру нового дня +${DAILY_CHIPS}. Если фишек меньше ${START_STACK}, пополним до ${START_STACK} дважды в сутки. Сброс в 00:00 UTC.`}</p>
      </Disclosure>
      <Disclosure label={textState.en ? "Quick table results" : "Итоги быстрого стола"} icon="chart">
      <Segments label={textState.en ? "Play mode" : "Режим игры"} labels={textState.en ? ["Manual", "Autoplay"] : ["Вручную", "Автоход"]} index={model.tab} select={index => {
          if (index && !model.tab) count("progress_auto");
          select(index);
        }} />
      <div class="progress-total">
        <span>{textState.en ? "Quick table · Net chips" : "Быстрый стол · За всё время"}</span>
        <strong><span class="chip" />{signed(model.stats.net)}</strong>
        {model.stats.hands > 1 && <Trend values={model.stats.trend} />}
        {model.stats.hands > 0 && <small>{textState.en ? "Hands: " : "Раздач: "}{model.stats.hands}{model.stats.hands > 20 && (textState.en ? " · Last 20 shown" : " · На графике последние 20")}</small>}
      </div>
      {model.stats.hands ? <dl class="progress-rows">
        <div><dt>{textState.en ? "Last session" : "Последняя сессия"} · {model.stats.lastHands} {textState.en ? "hands" : "разд."}</dt><dd>{signed(model.stats.last)}</dd></div>
        <div><dt>{textState.en ? "Today" : "Сегодня"} · UTC</dt><dd>{signed(model.stats.today)}</dd></div>
        <div><dt>{textState.en ? "Last 7 days" : "За 7 дней"}</dt><dd>{signed(model.stats.week)}</dd></div>
        <div><dt>{textState.en ? "Best session" : "Лучшая сессия"}</dt><dd>{signed(model.stats.best ?? 0)}</dd></div>
      </dl> : <p class="note">{textState.en ? "Finish a hand at the quick table to see results." : "Завершите раздачу за быстрым столом, чтобы увидеть результат."}</p>}
      <p class="note">{model.tab ? textState.en ? "Includes autoplay and timeouts." : "Здесь раздачи с автоходом или пропуском хода." : textState.en ? "Quick table only. No credits, autoplay or timeouts." : "Выигрыш минус потери. Без начислений, автохода и пропусков."}</p>
      </Disclosure>
      <h3>{textState.en ? "Recent changes" : "Последние операции"}</h3>
      <dl class="progress-rows">
        {<For each={model.wallet.entries}>{entry => <div>
          <dt>{labels()[entry.kind]}{entry.hand ? " №" + entry.hand : ""} {entry.at && <small>{new Date(entry.at).toLocaleString(textState.en ? "en-GB" : "ru-RU", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "UTC"
                })} UTC</small>}</dt>
          <dd>{signed(entry.amount)}</dd>
        </div>}</For>}
      </dl>
    </Popup>}
  </>;
}
