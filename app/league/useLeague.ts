import { watch } from "@/client/reactivity";
import { createMemo, createSignal } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import { useRoomSocket } from "@/components/roomSocket";
import { useArcade } from "@/components/arcade";
import type { ClientMessage } from "@/lib/room/protocol";
import { division, LEAGUE, type LeagueMessage, type LeagueView, type Rank } from "@/lib/room/league";
import { useGame } from "@/store";
import { track } from "@/lib/analytics";
import { cue, setScene } from "@/components/arcade/audio";
export function useLeague(_token: string) {
  const [menu, update] = createStore<{view?: LeagueView}>({});
  const [match, setMatch] = createSignal<LeagueView>();
  const model = {
    get view() {
      return match() ?? menu.view;
    }
  };
  const arcadeState = useArcade();
  const [change, setChange] = createSignal(0);
  const [dismissed, dismiss] = createSignal(false);
  const [played, markPlayed] = createSignal(false);
  const [selected, selectPlayer] = createSignal<Rank>();
  watch(() => [], () => {
    const resetSelection = () => selectPlayer(undefined);
    window.addEventListener("popstate", resetSelection);
    window.addEventListener("pageshow", resetSelection);
    return () => {
      window.removeEventListener("popstate", resetSelection);
      window.removeEventListener("pageshow", resetSelection);
    };
  });
  const [online, connect] = createSignal(false);
  const [error, warn] = createSignal("");
  const transmit = useRoomSocket({
    room: LEAGUE,
    token: _token,
    onOpen: () => connect(true),
    onClose: () => { connect(false); useGame.getState().cancelRoomAction(); },
    onMessage(_event) {
      const data = JSON.parse(_event.data);
      if (data.type === "error") {
        useGame.getState().cancelRoomAction();
        return warn(data.message);
      }
      if (data.type !== "league") return;
      if (model.view && data.visibilityRevision !== model.view.visibilityRevision) selectPlayer(undefined);
      if (data.table && !model.view?.table) {
        markPlayed(true);
        if (location.hash === "#friends") {
          window.history.replaceState(window.history.state, "", location.pathname + location.search);
          window.dispatchEvent(new Event("hashchange"));
        }
        dismiss(false);
        useGame.getState().enterRoom(sendMove);
        selectPlayer(undefined);
        setChange(0);
        track("duel");
        cue("match");
      }
      if (data.result && model.view?.table) {
        if (data.finalHand) useGame.getState().applyRoomView({
          ...model.view.table,
          game: data.finalHand,
          turnDeadline: null
        });
        if (arcadeState.options.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) setChange(data.result.delta);
        track("duel_end");
        const promoted = data.me.rating > model.view.me!.rating && division(data.me.rating) !== division(model.view.me!.rating);
        cue(promoted ? "promotion" : data.result.score === 1 ? "duelWin" : data.result.score === 0 ? "loss" : "split");
      }
      if (data.table) useGame.getState().applyRoomView(data.table);
      if (data.table) setMatch(data);
      else {
        update("view", reconcile({...data, finalHand: undefined}));
        setMatch(undefined);
      }
    }
  });
  const send = (_message: LeagueMessage) => {
    if (_message.type === "queue") track("queue");
    warn("");
    transmit(JSON.stringify(_message));
  };
  const inMatch = createMemo(() => !!model.view?.table);
  watch(() => [inMatch()], () => {
    setScene(inMatch() ? "duel" : "menu");
  });
  function sendMove(_message: ClientMessage) {
    if (_message.type === "deal" || _message.type === "act" || _message.type === "react" || _message.type === "coach" || _message.type === "auto") send(_message);
  }
  return {
    get change() {
      return change();
    },
    get dismissed() {
      return dismissed();
    },
    dismiss,
    get played() {
      return played();
    },
    get view() {
      return model.view;
    },
    get selected() {
      return selected();
    },
    selectPlayer,
    get online() {
      return online();
    },
    get error() {
      return error();
    },
    warn,
    send,
    get inMatch() {
      return inMatch();
    }
  };
}
