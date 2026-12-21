import { For } from "solid-js";
import { createSignal, createMemo, Show } from "solid-js";
import { savedName, saveName } from "@/lib/room/identity";
import { type ClientMessage } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { count } from "@/lib/analytics";
import { invitation, shareVKRoom } from "@/components/platform/host";
import { copyLink, shareLink } from "@/components/sharing";
import { Disclosure, Icon } from "@/components/arcade";
import { signed } from "@/lib/room/progress";
import { useText } from "@/components/locale";
import { SeatAvatar } from "@/components/table";
import { rivals } from "@/lib/game/crew";
export function RoomPanel(_props: {
  send: (message: ClientMessage) => void;
}) {
  const model = {
    get room() {
      return room();
    },
    get name() {
      return name();
    }
  };
  const textState = useText();
  const [picked, pick] = createSignal("");
  const room = createMemo(() => useGame(state => state.room));
  const [name, rename] = createSignal(savedName());
  const [copy, setCopy] = createSignal("Пригласить");
  const contentView = () => {
    const panelState = {
      get me() {
        return me();
      }
    };
    const currentRoom = model.room;
    if (!currentRoom) return null;
    const me = () => currentRoom.seats.find(seat => seat?.seatId === currentRoom.mySeatId);
    const host = () => panelState.me && panelState.me.seatId === currentRoom.hostSeatId;
    const players = () => currentRoom.seats.filter(Boolean).length;
    const people = () => currentRoom.seats.filter(seat => seat && !seat.isBot).length;
    return <section class="room-panel">
    {currentRoom.quick ? <div class="room-code">За столом: {people()} · Боты: {players() - people()}</div> : <div class="room-code">{currentRoom.code} · {players()}/6
      <button class="small-link" onClick={async () => {
          const url = invitation(currentRoom.code, location.origin);
          if (await shareVKRoom(url)) return;
          if (url.startsWith("https://") && (await shareLink(url, "Pixel Poker · Стол " + currentRoom.code))) return;
          try {
            await copyLink(url);
            count("invite_copy");
            setCopy(url === currentRoom.code ? "Код скопирован" : "Ссылка скопирована");
          } catch {
            setCopy("Код: " + currentRoom.code);
          }
        }}><Icon name="copy" />{copy()}</button>
    </div>}
    {currentRoom.session && <div class="rank-strip">
      <div>{textState.en ? "Hands" : "Раздач"}<strong>{currentRoom.session.hands}</strong></div>
      <div>{textState.en ? "Manual" : "Вручную"}<strong>{signed(currentRoom.session.manual)}</strong></div>
      <div>{textState.en ? "Auto" : "Авто"}<strong>{signed(currentRoom.session.auto)}</strong></div>
    </div>}
    {currentRoom.quick && !panelState.me && <a href="/" class="small-link">В лобби</a>}
    {!currentRoom.quick && !panelState.me && players() < 6 && <form class="inline-form" onSubmit={event => {
        event.preventDefault();
        if (!model.name.trim()) return;
        saveName(model.name.trim());
        const seatIndex = picked() !== "" && !currentRoom.seats[Number(picked())] ? Number(picked()) : undefined;
        _props.send({
          type: "sit",
          name: model.name.trim(),
          seatIndex
        });
      }}>
      <input id="name-input" placeholder="Имя" aria-label="Ваше имя" value={model.name} onInput={event => rename(event.target.value)} maxlength={16} />
      <select aria-label="Место за столом" value={picked() && !currentRoom.seats[Number(picked())] ? picked() : ""} onInput={event => pick(event.target.value)}>
        <option value="">Любое</option>
        {<For each={currentRoom.seats}>{(seat, index) => !seat && <option value={index()}>№ {index() + 1}</option>}</For>}
      </select>
      <button class="key gold" disabled={!model.name.trim()}>Сесть</button>
    </form>}
    {!currentRoom.quick && !panelState.me && players() === 6 && <span>Все места заняты. Можно наблюдать за игрой.</span>}
    {host() && <button class="setting" aria-pressed={currentRoom.allowAuto !== false} onClick={() => _props.send({
        type: "allowAuto",
        on: currentRoom.allowAuto === false
      })}>Разрешить автоход<span class="lever" /></button>}
    {host() && <div class="inline-form">
      {players() < 6 && <button class="key" onClick={() => _props.send({
          type: "addBot"
        })}>+ Бот</button>}
      {!currentRoom.started && <button class="key gold" disabled={players() < 2} onClick={() => _props.send({
          type: "start"
        })}>Начать</button>}
    </div>}
    {panelState.me && !host() && !currentRoom.started && !currentRoom.quick && <span>Ждём, пока ведущий начнёт игру</span>}
    {panelState.me?.away && <button class="key mint" onClick={() => _props.send({
        type: "back"
      })}>Вернуться</button>}
    {panelState.me && <Disclosure initial={currentRoom.started} label="Участники" icon="friends">
      {<For each={currentRoom.seats}>{(seat, index) => seat && <Show keyed when={String(seat.seatId)}>{_key => <div class="sizes room-person">
        <SeatAvatar mine={seat === panelState.me} crew={seat.isBot} profile={seat.profile} slot={seat.personality ? rivals[seat.personality].portrait : seat.profile?.avatar ?? index()} />
        <span>{seat.profile?.displayName ?? seat.name} <small>{[seat.isBot ? "Бот" : seat.seatId === currentRoom.hostSeatId ? "Ведущий" : "", seat.auto ? "Автоход" : seat.coached ? "С тренером" : ""].filter(Boolean).join(" · ")}</small></span>
        {host() && seat !== panelState.me && <button class="small-link" disabled={seat.leaving} onClick={() => _props.send({
                type: seat.isBot ? "removeBot" : "kick",
                seatId: seat.seatId
              })}>{seat.leaving ? "Выходит" : "Убрать"}</button>}
      </div>}</Show>}</For>}
    </Disclosure>}
  </section>;
  };
  return <>{contentView()}</>;
}
