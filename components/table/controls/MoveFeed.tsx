import { For, createSignal, createMemo, type JSX } from "solid-js";
import { watch, reference } from "@/client/reactivity";
import { Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
import { useGame } from "@/store";
import { positionName, type ActionEvent } from "@/lib/game";
import { positions } from "@/lib/coach/preflop";
import { describeMove, stages } from "../tools";
export type FeedPanel = "log" | "emotes" | null;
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
  function name(event: ActionEvent) {
    const player = model.game.players.find(entry => entry.id === event.playerId);
    return event.playerId === heroId() ? textState.t("Вы") : player && textState.playerName(player, model.room);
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
  panel: FeedPanel;
  select: (panel: FeedPanel) => void;
  leaving: boolean;
}) {
  const movesState = useMoves();
  const solo = createMemo(() => useGame(state => state.kind === "solo")),
    paused = createMemo(() => useGame(state => state.manualPause)),
    togglePause = createMemo(() => useGame(state => state.togglePause)),
    react = createMemo(() => useGame(state => state.react));
  const canReact = () => movesState.room?.mySeatId && movesState.game.handOver && movesState.room.reactions?.[movesState.heroId] === undefined && movesState.game.players.some(player => player.id === movesState.heroId);
  const recent = reference<HTMLButtonElement>(null);
  watch(() => [_props.panel, _props.select], () => {
    if (!_props.panel) return;
    const select = _props.select;
    function outside(event: Event) {
      if (event.target instanceof Element && !event.target.closest(".move-log,.move-feed")) select(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      select(null);
      recent.current?.focus();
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
  const size = () => movesState.game.history.length;
  const reactions = () => canReact() && _props.panel === "emotes";
  const warning = () => movesState.room?.missedTurn && !movesState.game.handOver && movesState.game.players[movesState.game.toAct]?.id === movesState.heroId;
  return <div class="move-feed">
    {solo() && <button class="tempo" aria-label={movesState.t(paused() ? "Продолжить" : "Пауза")} onClick={togglePause()}><Icon name={paused() ? "play" : "pause"} /></button>}
    {movesState.room?.mySeatId && (canReact() ? <button class="tempo" aria-label={movesState.en ? "Reactions" : "Реакции"} aria-expanded={!!reactions()} onClick={() => _props.select(reactions() ? null : "emotes")}><Icon name="smile" /></button> : <span class="hand-index" title={movesState.en ? "Hand" : "Раздача"}>№{movesState.game.handNumber}</span>)}
    {reactions() ? <div class="emote-keys">{<For each={movesState.en ? ["Nice!", "Wow!", "GG"] : ["Класс!", "Ого!", "GG"]}>{(label, index) => <button onClick={() => {
          _props.select(null);
          react()(index());
        }}>{label}</button>}</For>}</div> : <button ref={_element => {
      recent.current = _element;
    }} class="recent" aria-expanded={_props.panel === "log"} aria-label={movesState.t("Ходы раздачи")} onClick={() => {
      document.querySelector<HTMLButtonElement>(".game-shell .wager .cancel")?.click();
      _props.select(_props.panel === "log" ? null : "log");
    }}>
        {<For each={movesState.game.history.slice(-3)}>{event => <span><span>{movesState.name(event)}</span><b>{describeMove(event, movesState.en)}</b></span>}</For>}
        <small><Icon name={_props.panel === "log" ? "close" : "history"} />{size()}</small>
      </button>}
    {warning() && <span class="leaving-note" role="status">{movesState.en ? "Next timeout loses duel" : "Ещё пропуск и вы проиграете"}</span>}
    {_props.leaving && !reactions() && <span class="leaving-note" role="status">{movesState.en ? "Leaving after this hand" : "Выход после раздачи"}</span>}
    {_props.navigation}
  </div>;
}
export function MoveLog(_props: {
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
  const list = reference<HTMLDivElement>(null);
  const [reading, read] = createSignal<number | null>(null);
  const size = () => movesState.game.history.length;
  watch(() => [size(), reading()], () => {
    if (list.current && reading() === null) list.current.scrollTop = list.current.scrollHeight;
  });
  return <section class="move-log" aria-label={movesState.t("Ходы раздачи")}>
    <div ref={_element => {
      list.current = _element;
    }} tabindex={0} onScroll={event => {
      const {
        scrollHeight,
        scrollTop,
        clientHeight
      } = event.currentTarget;
      read(scrollHeight - scrollTop - clientHeight < 4 ? null : reading() ?? size());
    }}>
      <strong>№{movesState.game.handNumber} · {position() ? movesState.en ? position() : positions[position()] : movesState.t("Наблюдение")}</strong>
      {<For each={movesState.game.history}>{(event, index) => <div>
        {event.street !== movesState.game.history[index() - 1]?.street && <small>{movesState.t(stages[event.street])}</small>}
        <p><span>{movesState.name(event)}</span><b>{describeMove(event, movesState.en)}</b><span>{movesState.t("Банк")} {event.potAfter}</span></p>
      </div>}</For>}
    </div>
    <button aria-label={movesState.t("Закрыть")} onClick={() => _props.close()}><Icon name="close" /></button>
    {reading() !== null && reading()! < size() && <button class="unread" aria-label={movesState.en ? "Latest moves" : "Новые ходы"} onClick={() => read(null)}>+{size() - reading()!} ↓</button>}
  </section>;
}
