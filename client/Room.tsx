import { untrack, createSignal, onCleanup, Show } from "solid-js";
import { TableScreen } from "@/components/table";
import { TableIdentity } from "@/components/platform/TableIdentity";
import { RoomPanel } from "@/app/room/components";
import { openRoomSocket } from "@/components/roomSocket";
import { playerToken, savedName } from "@/lib/room/identity";
import { deepTable } from "@/lib/room/progress";
import { currentLanguage } from "@/lib";
import type { ClientMessage, ServerMessage } from "@/lib/room/protocol";
import { useGame } from "@/store";
import { count } from "@/lib/analytics";

export default function Room(_props: { code: string }) {
  const [skip, change] = createSignal("");
  return <Show keyed when={skip() || "initial"}>{key =>
    <TableRoom code={_props.code} skip={key === "initial" ? undefined : key} change={change} />}
  </Show>;
}

function TableRoom(_props: { code: string; skip?: string; change: (_key: string) => void }) {
  const [connected, setConnected] = createSignal(false);
  const [notice, setNotice] = createSignal("");
  const [error, setError] = createSignal(false);
  const [unavailable, setUnavailable] = createSignal("");
  const { enterRoom, applyRoomView } = useGame.getState();
  const code = untrack(() => _props.code);
  const quick = code === "QUICK-PLAY" || code === "QUICK-DEEP";
  let joining = false;
  let joined = false;
  let leaving = false;
  const [moving, setMoving] = createSignal("");
  const waitingSince = performance.now();
  let seated = false;
  if (!quick) count("private_open");
  let timer: number | undefined;

  function notify(_text: string, _error: boolean) {
    window.clearTimeout(timer);
    setError(_error);
    setNotice(_text);
    timer = window.setTimeout(() => setNotice(""), _error ? 3500 : 4500);
  }
  const socket = openRoomSocket({
    room: code,
    skip: untrack(() => _props.skip),
    token: playerToken(),
    onOpen() { joining = quick; },
    onClose() { setConnected(false); useGame.getState().cancelRoomAction(); },
    onMessage(_event) {
      const message: ServerMessage = JSON.parse(_event.data);
      if (message.type === "error") {
        setMoving("");
        leaving = false;
        useGame.getState().cancelRoomAction();
        if (message.seatUnavailable) {
          setUnavailable(message.message);
          socket.close();
          return;
        }
        return notify(message.message, true);
      }
      if (message.type !== "state") return;
      const view = message.view;
      if (moving() && view.mySeatId && !view.seats.some(seat => seat?.seatId === view.mySeatId && seat.leaving)) {
        leaving = false;
        setMoving("");
      }
      if (moving() && !view.mySeatId) {
        _props.change(moving());
        return;
      }
      if (quick && !seated && view.mySeatId && view.game?.players.some(player => player.id === view.mySeatId)) {
        seated = true;
        count("table_session");
        count("table_wait", Math.min(3600000, performance.now() - waitingSince));
      }
      if (!quick && !joined && view.mySeatId) {
        joined = true;
        count("private_join");
      }
      if (joining) {
        joining = false;
        if (view.mySeatId && view.game && (code === "QUICK-DEEP") !== (view.game.bb === deepTable.bb)) {
          const label = currentLanguage() === "en" ? "Rejoined your previous table: " : "Вернулись за прежний стол ";
          notify(label + view.game.sb + "/" + view.game.bb, false);
        }
        if (!leaving && !view.mySeatId && !view.waitingForSeat) {
          send({ type: "sit", name: savedName() || "P" + crypto.randomUUID().slice(0, 3).toUpperCase() });
        }
      }
      applyRoomView(quick && view.game?.handOver && !view.mySeatId ? { ...view, game: null } : view);
      setConnected(true);
    }
  });
  function send(_message: ClientMessage) { socket.send(JSON.stringify(_message)); }
  enterRoom(send);
  onCleanup(() => {
    socket.close();
    window.clearTimeout(timer);
  });
  return <Show when={!unavailable()} fallback={<div class="notice connection" role="alert">
    <strong>{unavailable()}</strong>
    <a class="key gold" href="/solo">{currentLanguage() === "en" ? "Free practice" : "Бесплатная тренировка"}</a>
    <a class="small-link" href="/">{currentLanguage() === "en" ? "Lobby" : "В лобби"}</a>
  </div>}>
    <Show when={notice()}><div role={error() ? "alert" : "status"} class="notice">{notice()}</div></Show>
    <TableIdentity><TableScreen quickLimit={quick ? (code === "QUICK-DEEP" ? "2/5" : "1/2") : undefined}
      moving={!!moving()} changeTable={_key => {
        if (moving() || !connected()) return;
        setMoving(_key);
        leaving = true;
        send({ type: "leave", afterHand: true });
      }}
      resume={() => send({type:"back"})} connected={connected()} leave={_afterHand => {
        const { game, heroId } = useGame.getState();
        if (quick && !leaving && game?.players.some(player => player.id === heroId && player.folded)) count("fold_exit");
        leaving = true;
        send({ type: "leave", afterHand: _afterHand });
      }}
      management={connected() ? <RoomPanel send={send}/> : <span>Подключение…</span>}/></TableIdentity>
  </Show>;
}
