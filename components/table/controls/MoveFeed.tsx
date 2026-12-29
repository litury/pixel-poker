import { For, createSignal, createMemo, createUniqueId, onCleanup } from "solid-js";
import type { JSX } from "@solidjs/web";
import { onMount } from "@/client/reactivity";
import { watch } from "@/client/reactivity";
import { Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
import { useGame } from "@/store";
import { positionName, type ActionEvent } from "@/lib/game";
import { positions } from "@/lib/coach/preflop";
import { describeMove, stages } from "../tools";
import { MoveFace } from "./TableStatus";
function useMoves() {
  const model = {
    get game() {
      return game();
    },
    get room() {
      return room();
    }
  };
  const textState = useText();
  const game = createMemo(() => useGame(state => state.game!)),
    room = createMemo(() => useGame(state => state.room)),
    heroId = createMemo(() => useGame(state => state.heroId));
  function name(_event: ActionEvent) {
    const player = model.game.players.find(entry => entry.id === _event.playerId);
    return _event.playerId === heroId() ? textState.t("Вы") : player && textState.playerName(player, model.room);
  }
  return {
    get game() {
      return model.game;
    },
    get room() {
      return model.room;
    },
    get heroId() {
      return heroId();
    },
    get en() {
      return textState.en;
    },
    get t() {
      return textState.t;
    },
    name
  };
}
export function MoveFeed(_props: {
  navigation: JSX.Element;
  leaving: boolean;
}) {
  const movesState = useMoves();
  const [panel, select] = createSignal<"log" | "emotes" | null>(null);
  const logId = createUniqueId();
  const solo = createMemo(() => useGame(state => state.kind === "solo")),
    paused = createMemo(() => useGame(state => state.manualPause)),
    togglePause = createMemo(() => useGame(state => state.togglePause)),
    react = createMemo(() => useGame(state => state.react));
  const canReact = () => movesState.room?.mySeatId && movesState.game.handOver && movesState.room.reactions?.[movesState.heroId] === undefined && movesState.game.players.some(player => player.id === movesState.heroId);
  let recent: HTMLButtonElement | undefined;
  function closeLog() {
    select(null);
    recent?.focus({ preventScroll: true });
  }
  watch(() => [panel()], () => {
    if (!panel()) return;
    function outside(_event: Event) {
      if (_event.target instanceof Element && !_event.target.closest(".move-log,.move-feed")) select(null);
    }
    function escape(_event: KeyboardEvent) {
      if (_event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      closeLog();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  });
  const reactions = () => canReact() && panel() === "emotes";
  watch(() => [movesState.game.handNumber], () => {
    select(null);
  });
  const warning = () => movesState.room?.missedTurn && !movesState.game.handOver && movesState.game.players[movesState.game.toAct]?.id === movesState.heroId;
  return <div class="move-feed">
    {solo() && <button class="tempo" aria-label={movesState.t(paused() ? "Продолжить" : "Пауза")} onClick={togglePause()}><Icon name={paused() ? "play" : "pause"} /></button>}
    {movesState.room?.mySeatId && <button class="tempo emote-trigger" disabled={!canReact()} title={movesState.en ? "React after a hand" : "Реакция после раздачи"} aria-label={movesState.en ? "Reactions" : "Реакции"} aria-expanded={!!reactions() ? "true" : "false"} onClick={() => select(reactions() ? null : "emotes")}><i class="smile-strip" aria-hidden="true" /></button>}
    {reactions() ? <div class="emote-keys">{<For each={movesState.en ? ["Nice!", "Wow!", "GG"] : ["Класс!", "Ого!", "GG"]}>{(label, index) => <button onClick={() => {
          select(null);
          react()(index());
        }}>{label}</button>}</For>}</div> : <button ref={_element => {
      recent = _element;
    }} class="recent" aria-controls={panel() === "log" ? logId : undefined} aria-expanded={panel() === "log" ? "true" : "false"} aria-label={movesState.t("Ходы раздачи")} onClick={() => {
      select(panel() === "log" ? null : "log");
    }}>
        <For each={movesState.game.history.slice(-3)}>{event => <span data-move={event.type}>
          <MoveFace id={event.playerId} /><span>{movesState.name(event)}</span><b>{describeMove(event, movesState.en)}</b>
        </span>}</For>
        <small><i class="book-strip" aria-hidden="true" /><Icon name="arrow" /></small>
      </button>}
    {panel() === "log" && <MoveLog id={logId} close={closeLog} />}
    {warning() && <span class="leaving-note" role="status">{movesState.en ? "Next timeout loses duel" : "Ещё пропуск и вы проиграете"}</span>}
    {_props.leaving && !reactions() && <span class="leaving-note" role="status">{movesState.en ? "Leaving after this hand" : "Выход после раздачи"}</span>}
    {_props.navigation}
  </div>;
}
function MoveLog(_props: {
  id: string;
  close: () => void;
}) {
  const model = {
    get seat() {
      return seat();
    }
  };
  const movesState = useMoves();
  const seat = () => movesState.game.players.findIndex(player => player.id === movesState.heroId);
  const position = () => model.seat >= 0 ? positionName(movesState.game, model.seat) : "";
  let list: HTMLDivElement | undefined;
  let log!: HTMLElement;
  onMount(() => {
    const feed = log.parentElement!;
    const pocket = feed.closest(".game-shell")?.querySelector(".seat.mine .pocket");
    if (!pocket) return;
    function placeLog() {
      const cards = pocket!.getBoundingClientRect();
      const row = feed.getBoundingClientRect();
      const side = row.right - cards.right - 20;
      const offset = side >= 260 ? 6 : Math.max(6, row.top - cards.top + 10);
      log.style.bottom = "calc(100% + " + offset + "px)";
      log.style.width = side >= 260 ? Math.min(350, side) + "px" : "100%";
      log.style.maxHeight = Math.max(96, row.top - offset - 60) + "px";
    }
    placeLog();
    const observer = new ResizeObserver(placeLog);
    observer.observe(feed);
    observer.observe(pocket);
    window.addEventListener("resize", placeLog);
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener("resize", placeLog);
    });
  });
  const [reading, read] = createSignal<number | null>(null);
  const size = () => movesState.game.history.length;
  watch(() => [size(), reading()], () => {
    if (list && reading() === null) list.scrollTop = list.scrollHeight;
  });
  return <section ref={log} id={_props.id} class="move-log" aria-label={movesState.t("Ходы раздачи")}>
    <header><strong>{movesState.en ? "Hand" : "Раздача"} №{movesState.game.handNumber}</strong>
      <span>{position() ? movesState.en ? position() : positions[position()] : movesState.t("Наблюдение")}</span>
      <button aria-label={movesState.t("Закрыть")} onClick={() => _props.close()}><Icon name="close" /></button>
    </header>
    <div ref={_element => {
      list = _element;
    }} tabindex={0} onScroll={event => {
      const {
        scrollHeight,
        scrollTop,
        clientHeight
      } = event.currentTarget;
      read(scrollHeight - scrollTop - clientHeight < 4 ? null : reading() ?? size());
    }}>
      {<For each={movesState.game.history}>{(event, index) => <div>
        {event.street !== movesState.game.history[index() - 1]?.street && <small>{movesState.t(stages[event.street])}</small>}
        <p data-move={event.type}><MoveFace id={event.playerId} /><span>{movesState.name(event)}</span><b>{describeMove(event, movesState.en)}</b><span>{movesState.t("Банк")} {event.potAfter}</span></p>
      </div>}</For>}
    </div>
    {reading() !== null && reading()! < size() && <button class="unread" aria-label={movesState.en ? "Latest moves" : "Новые ходы"} onClick={() => read(null)}>+{size() - reading()!} ↓</button>}
  </section>;
}
