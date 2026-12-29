import { lobby } from "./lobbyMessages";
import { lazy } from "solid-js";
import { Icon, Controls, Popup } from "@/components/arcade";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { Archive } from "@/components/menu";
import { ProgressStrip } from "@/app";
const Guide = lazy(() => import("@/app/Guide").then(_module => ({ default: _module.Guide })));
import { createSignal, For, onCleanup, Show } from "solid-js";
import { useText } from "@/components/locale";
import { readPractice, SERIES_LENGTH } from "@/lib/training";
import { activeGame } from "@/store/active";
import { makeRoomCode, START_STACK } from "@/lib/room/protocol";
import { rankedTable } from "@/lib/room/progress";
import { router } from "./navigation";
import { count } from "@/lib/analytics";
import { UpdateNotice } from "@/components/arcade/Version";

function Join() {
  const text = useText();
  const copy = () => text.messages(lobby);
  const [code, change] = createSignal("");
  return <>
    <button class="key mint" onClick={() => router.push("/room/" + makeRoomCode())}>{copy().createTable}</button>
    <a class="small-link" href="/league#friends"><Icon name="friends"/>{copy().friendsAndRequests}</a>
    <form class="join" onSubmit={_event => {
      _event.preventDefault();
      if (code().length === 5) router.push("/room/" + code());
    }}>
      <label for="code">{copy().roomCode}</label>
      <div class="code-slots">
        <input id="code" autocomplete="off" autocapitalize="characters" spellcheck={false} value={code()}
          onInput={_event => change(_event.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}/>
        <For each={[0,1,2,3,4]}>{_index => <span aria-hidden="true" class={code().length === _index ? "cursor-slot" : ""}>{code()[_index]}</span>}</For>
      </div>
      <button class="key gold" disabled={code().length !== 5}>{copy().join}</button>
    </form>
  </>;
}

export function Lobby() {
  const text = useText();
  const copy = () => text.messages(lobby);
  const resume = () => {
    return activeGame?.(state=>state.kind==="solo" && !!state.game && !state.game.handOver);
  };
  const [hands,setHands]=createSignal(readPractice().hands % SERIES_LENGTH);
  const refreshHands=()=>setHands(readPractice().hands % SERIES_LENGTH);
  window.addEventListener("pixel-training-updated",refreshHands);
  onCleanup(()=>window.removeEventListener("pixel-training-updated",refreshHands));
  const [panel, show] = createSignal<"friends" | "rules">();
  const [archive, openHistory] = createSignal(false);
  const friends = () => copy().privateTable;
  const rules = () => copy().howToPlay;
  const close = () => show(undefined);
  return <main class="lobby">
    <div aria-hidden="true" class="night-air"><i/><i/><i/><i/><i/><i/></div>
    <nav>
      <a class="square" aria-label={copy().profile} href="/profile"><MyAvatar/></a>
      <Controls/>
    </nav>
    <section class="attract">
      <h1 class="logo" aria-label="Pixel Poker"/>
      <ProgressStrip/>
      <div class="lobby-menu">
        <a class="key gold" href="/room/QUICK-PLAY" onClick={() => count("quick_click")} onPointerDown={() => void import("./Room").catch(() => {})}><Icon name="play"/>{copy().quickTable} <small><span class="chip" /> {START_STACK}</small></a>
        <div class="menu-links lobby-secondary">
          <a href="/solo"><Icon name="cards"/>{resume() ? (copy().resume) + " · " + hands() + "/" + SERIES_LENGTH : copy().practice}</a>
          <a href="/league"><Icon name="duel"/><span>{copy().duel}<br/><small>Elo · <span class="chip" />&nbsp;{rankedTable.stack}</small></span></a>
        </div>
        <div class="menu-links lobby-secondary">
          <a href="/daily"><Icon name="sun"/>{copy().dailyHand}</a>
          <button onClick={() => show("friends")}><Icon name="friends"/>{friends()}</button>
        </div>
        <div class="menu-links lobby-tools">
          <a href="/ranking"><Icon name="trophy"/>{copy().rankings}</a>
          <button class="history-link" onClick={() => openHistory(true)}><Icon name="history"/>{copy().history}</button>
          <button onClick={() => show("rules")}><Icon name="book"/>{rules()}</button>
        </div>
        <UpdateNotice en={text.en}/>
      </div>
    </section>
    <Show when={panel() === "rules"}><Popup menu title={rules()} close={close}><Guide/></Popup></Show>
    <Show when={archive()}><Archive close={() => openHistory(false)}/></Show>
    <Show when={panel() === "friends"}><Popup menu title={friends()} close={close}><Join/></Popup></Show>
  </main>;
}
