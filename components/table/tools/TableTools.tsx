import { untrack, createContext, useContext, createSignal, createMemo } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import type { ActionEvent } from "@/lib/game";
import { TURN_SECONDS } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { Disclosure, Segments } from "@/components/arcade";
import { handClass } from "@/lib/poker/ranges";
import { RANKS } from "@/lib/poker/cards";
import { cue, foley } from "@/components/arcade/audio";
import { useText } from "@/components/locale";
import { impact } from "@/components/platform/host";
type Settings = {
  fastAuto: boolean;
  blinds: boolean;
  timer: boolean;
  foldLeft: boolean;
  fastFold: boolean;
};
const defaults: Settings = {
  fastAuto: false,
  blinds: false,
  timer: true,
  foldLeft: false,
  fastFold: false
};
export const TableOptions = createContext(defaults);
export function useTableOptions() {
  const [settings, set] = createSignal((() => {
    try {
      const data = JSON.parse(localStorage.getItem("pixel-table") ?? "null");
      if (data) return {
        fastAuto: data.fastAuto === true,
        blinds: data.blinds === true,
        timer: data.timer !== false,
        foldLeft: data.foldLeft === true,
        fastFold: data.fastFold === true
      };
    } catch {}
    return defaults;
  })());
  function toggle(_key: keyof Settings) {
    const updated = {
      ...settings(),
      [_key]: !settings()[_key]
    };
    set(updated);
    try {
      localStorage.setItem("pixel-table", JSON.stringify(updated));
    } catch {}
  }
  return {
    get settings() {
      return settings();
    },
    toggle
  };
}
export function TableSettings(_props: {
  toggle: (key: keyof Settings) => void;
}) {
  const textState = useText();
  const kind = createMemo(() => useGame(state => state.kind)),
    botDelayMs = createMemo(() => useGame(state => state.botDelayMs)),
    setTempo = createMemo(() => useGame(state => state.setTempo));
  const settings = useContext(TableOptions);
  const delays = () => [1550, 900, 440, 0];
  return <Disclosure label={textState.t("За столом")} icon="cards" initial>
    <button class="setting" aria-pressed={settings.fastAuto ? "true" : "false"} onClick={() => _props.toggle("fastAuto")}>
      <span>{textState.en ? "Autoplay speed" : "Скорость автохода"} · {settings.fastAuto ? "×2" : "×1"}</span><span class="lever" />
    </button>
    <button class="setting" aria-pressed={settings.foldLeft ? "true" : "false"} onClick={() => _props.toggle("foldLeft")}>
      <span>{textState.t("Сброс слева")}<small>{settings.foldLeft ? [textState.t("Сброс"), textState.t("Колл"), textState.t("Рейз")].join(" · ") : [textState.t("Рейз"), textState.t("Колл"), textState.t("Сброс")].join(" · ")}</small></span>
      <span class="lever" aria-hidden="true" />
    </button>
    <button class="setting" aria-pressed={settings.blinds ? "true" : "false"} onClick={() => _props.toggle("blinds")}>{textState.t("Стеки в больших блайндах")}<span class="lever" /></button>
    {kind() === "solo" && <>
      <button class="setting" aria-pressed={settings.fastFold ? "true" : "false"} onClick={() => _props.toggle("fastFold")}>
        <span>{textState.t("Быстрый сброс")}<small>{textState.t("После сброса сразу раздать новые карты")}</small></span><span class="lever" />
      </button>
      <button class="setting" aria-pressed={settings.timer ? "true" : "false"} onClick={() => _props.toggle("timer")}><span>{textState.t("Таймер тренировки")}<small>{textState.t("15 с · Авточек или пас · Без XP за пропуск")}</small></span><span class="lever" /></button>
      <div class="tempo-options"><Segments label={textState.t("Темп ботов")} labels={["Медленно", "Обычно", "Быстро", "По шагам"].map(textState.t)} index={delays().indexOf(botDelayMs())} select={index => setTempo()(delays()[index])} /></div>
    </>}
  </Disclosure>;
}
const verbs = {
  fold: "пас",
  call: "колл",
  check: "чек",
  raise: "рейз до",
  bet: "ставка",
  allin: "олл-ин",
  sb: "МБ",
  bb: "ББ"
};
export const stages = {
  preflop: "Префлоп",
  flop: "Флоп",
  turn: "Тёрн",
  river: "Ривер",
  showdown: "Вскрытие"
};
const englishVerbs = {
  fold: "fold",
  call: "call",
  check: "check",
  raise: "raise to",
  bet: "bet",
  allin: "all-in",
  sb: "SB",
  bb: "BB"
};
export function describeMove(_event: ActionEvent, _en = false) {
  if (_event.timedOut) return _event.type === "check" ? _en ? "Auto-check" : "Авточек" : _en ? "Auto-fold" : "Автопас";
  const amount = _event.type === "call" ? _event.added : _event.to;
  return (_en ? englishVerbs : verbs)[_event.type] + (_event.added ? " " + amount : "");
}
export function pocketName(_hole: number[], _translate: (text: string) => string) {
  const cls = handClass(_hole[0], _hole[1]);
  if (cls.length === 2) return _translate("Пара") + " " + cls.replaceAll("T", "10");
  const suited = cls.endsWith("s");
  if (suited && RANKS.indexOf(cls[0]) - RANKS.indexOf(cls[1]) === 1) return _translate("Одномастная связка");
  return _translate(suited ? "Одномастные" : "Разномастные");
}
export function TurnMeter(_props: {
  deadline?: number | null;
  paused: boolean;
  mine: boolean;
  hand: number;
  step: number;
}) {
  const textState = useText();
  const sounded = reference(6);
  const skew = createMemo(() => useGame(state => state.clockSkew));
  const duration = createMemo(() => useGame(state => (state.room?.turnSeconds ?? TURN_SECONDS) * 1000));
  const [left, setLeft] = createSignal(untrack(() => _props.deadline ? _props.deadline - Date.now() - skew() : duration()));
  const finished = () => !_props.deadline && left() === 0;
  watch(() => [_props.deadline, _props.paused, skew(), finished()], () => {
    if (_props.paused || finished()) return;
    let previous = Date.now();
    const clock = setInterval(() => {
      const now = Date.now();
      const elapsed = now - previous;
      previous = now;
      if (!_props.deadline && (document.hidden || document.querySelector("dialog[open]"))) return;
      setLeft(value => Math.max(0, _props.deadline ? _props.deadline - now - skew() : value - elapsed));
    }, 150);
    return () => clearInterval(clock);
  });
  watch(() => [finished(), _props.mine, _props.paused, _props.hand, _props.step], () => {
    if (finished() && _props.mine && !_props.paused) useGame.getState().expireTurn(_props.hand, _props.step);
  });
  const seconds = () => Math.ceil(Math.max(0, left()) / 1000);
  watch(() => [seconds(), _props.deadline, _props.mine, _props.paused], () => {
    if (!_props.mine || _props.paused || seconds() >= sounded.current || seconds() === 0) return;
    sounded.current = seconds();
    if (document.hidden) return;
    if (seconds() === 3 && document.documentElement.dataset.haptics === "on") impact(false);
    if (seconds() === 5) {
      if (!_props.deadline) cue("warning");
    } else foley("fuse");
  });
  const fraction = () => Math.min(1, Math.max(0, left()) / duration());
  return <span role="timer" aria-label={textState.en ? seconds() + " seconds left" : "Осталось секунд: " + seconds()} class={"turn-meter " + (seconds() <= 5 ? "last" : fraction() <= .5 ? "soon" : "") + (_props.paused ? " paused" : "") + (!seconds() ? " spent" : "")}>
    <span class="cord" aria-hidden="true"><i style={{
        "width": fraction() * 100 + "%"
      }} /></span>
    <b>{seconds()}{textState.en ? "s" : "с"}</b>
  </span>;
}
