import { usePortrait } from "@/components/platform/portrait";
import { For } from "solid-js";
import { createSignal, createMemo, Show } from "solid-js";
import { type ClientMessage } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { Invite } from "@/components/sharing/Invite";
import { Disclosure } from "@/components/arcade";
import { signed } from "@/lib/room/progress";
import { useText } from "@/components/locale";
import { SeatAvatar } from "@/components/table";
export function RoomPanel(_props: {
  send: (message: ClientMessage) => void;
}) {
  const model = {
    get name() {
      return portrait()?.name || "Player";
    }
  };
  const textState = useText();
  const [picked, pick] = createSignal("");
  const room = createMemo(() => useGame(state => state.room));
  const portrait = usePortrait();
  return <Show when={room()}>{currentRoom => {
    const panelState = {
      get me() {
        return me();
      }
    };
    const me = () => currentRoom().seats.find(seat => seat?.seatId === currentRoom().mySeatId);
    const host = () => panelState.me && panelState.me.seatId === currentRoom().hostSeatId;
    const players = () => currentRoom().seats.filter(Boolean).length;
    const people = () => currentRoom().seats.filter(seat => seat && !seat.isBot).length;
    return <section class="room-panel">
    {currentRoom().quick ? <div class="room-code">
      {textState.en ? "Players" : "Игроки"} {people()}/6
      {people() < 6 && currentRoom().tableKey && <Invite code={"quick_" + (location.pathname.endsWith("DEEP") ? "DEEP" : "PLAY") + "_" + currentRoom().tableKey} />}
    </div> : <div class="room-code">{currentRoom().code} · {players()}/6
      {players() < 6 && <Invite code={currentRoom().code}/>}
    </div>}
    {currentRoom().session && <div class="rank-strip">
      <div>{textState.en ? "Hands" : "Раздач"}<strong>{currentRoom().session!.hands}</strong></div>
      <div>{textState.en ? "Manual" : "Вручную"}<strong>{signed(currentRoom().session!.manual)}</strong></div>
      <div>{textState.en ? "Auto" : "Авто"}<strong>{signed(currentRoom().session!.auto)}</strong></div>
    </div>}
    {currentRoom().quick && !panelState.me && <a href="/" class="small-link">{textState.en ? "Lobby" : "В лобби"}</a>}
    {!currentRoom().quick && !panelState.me && players() < 6 && <form class="inline-form" onSubmit={event => {
        event.preventDefault();
        if (!model.name.trim()) return;
        const seatIndex = picked() !== "" && !currentRoom().seats[Number(picked())] ? Number(picked()) : undefined;
        _props.send({
          type: "sit",
          name: model.name,
          seatIndex
        });
      }}>
      <strong>{model.name}</strong>
      <select aria-label={textState.en ? "Seat" : "Место за столом"} value={picked() && !currentRoom().seats[Number(picked())] ? picked() : ""} onInput={event => pick(event.target.value)}>
        <option value="">{textState.en ? "Any" : "Любое"}</option>
        {<For each={currentRoom().seats}>{(seat, index) => !seat && <option value={index()}>№ {index() + 1}</option>}</For>}
      </select>
      <button class="key gold" disabled={!model.name.trim()}>{textState.en ? "Sit down" : "Сесть"}</button>
    </form>}
    {!currentRoom().quick && !panelState.me && players() === 6 && <span>{textState.en ? "Table full. You can spectate." : "Все места заняты. Можно наблюдать за игрой."}</span>}
    {host() && <div class="inline-form">
      {players() < 6 && <button class="key" onClick={() => _props.send({
          type: "addBot"
        })}>{textState.en ? "+ Bot" : "+ Бот"}</button>}
      {!currentRoom().started && <button class="key gold" disabled={players() < 2} onClick={() => _props.send({
          type: "start"
        })}>{textState.en ? "Start" : "Начать"}</button>}
    </div>}
    {panelState.me && !host() && !currentRoom().started && !currentRoom().quick && <span>{textState.en ? "Waiting for the host to start" : "Ждём, пока ведущий начнёт игру"}</span>}
    {panelState.me?.away && <button class="key mint" onClick={() => _props.send({
        type: "back"
      })}>{textState.en ? "Rejoin" : "Вернуться"}</button>}
    {panelState.me && <Disclosure initial={currentRoom().started} label={textState.en ? "Players" : "Участники"} icon="friends">
      {<For each={currentRoom().seats}>{(seat, index) => seat && <Show keyed when={String(seat.seatId)}>{_key => <div class="sizes room-person">
        <SeatAvatar mine={seat === panelState.me} crew={seat.isBot} personality={seat.personality} profile={seat.profile} slot={index()} />
        <span>{seat.profile?.displayName ?? seat.name} <small>{[seat.isBot ? (textState.en ? "Bot" : "Бот") : seat.seatId === currentRoom().hostSeatId ? (textState.en ? "Host" : "Ведущий") : "", seat.auto ? (textState.en ? "Autoplay" : "Автоход") : seat.coached ? (textState.en ? "With coach" : "С тренером") : ""].filter(Boolean).join(" · ")}</small></span>
        {host() && seat !== panelState.me && <button class="small-link" disabled={seat.leaving} onClick={() => _props.send({
                type: seat.isBot ? "removeBot" : "kick",
                seatId: seat.seatId
              })}>{seat.leaving ? (textState.en ? "Leaving" : "Выходит") : (textState.en ? "Remove" : "Убрать")}</button>}
      </div>}</Show>}</For>}
    </Disclosure>}
  </section>;
  }}</Show>;
}
