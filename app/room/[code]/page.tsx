"use client";
import { TableScreen } from "@/components/table";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRoomSocket } from "@/components/roomSocket";
import { RoomPanel } from "../components";
import { playerToken,savedName } from "@/lib/room/identity";
import { type ClientMessage, type ServerMessage } from "@/lib/room/protocol";
import { useGame } from "@/store/game";
import {TableIdentity} from "@/components/platform/TableIdentity";
import {useText} from "@/components/locale";
import {deepTable} from "@/lib/room/progress";

export default function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const roomCode = String(code).toUpperCase();
  // Read from localStorage on the client only (null during server rendering)
  const token = useSyncExternalStore(noopSubscribe, playerToken, () => null);
  if (!token) return null;
  return <TableIdentity><Room key={roomCode} code={roomCode} token={token} /></TableIdentity>;
}

const noopSubscribe = () => () => {};

function Room({ code, token }: { code: string; token: string }) {
  const enterRoom = useGame((s) => s.enterRoom);
  const applyRoomView = useGame((s) => s.applyRoomView);
  const checkJevAsync = useGame((s) => s.checkJevAsync);
  const room = useGame((s) => s.room);
  const [connected, setConnected] = useState(false);
  const joining=useRef(false);
  const {en}=useText();
  const [restored,setRestored]=useState("");
  useEffect(()=>{
    if(!restored) return;
    const timer=setTimeout(()=>setRestored(""),4500);
    return ()=>clearTimeout(timer);
  },[restored]);
  const [error, setError] = useState<string | null>(null);

  const transmit = useRoomSocket({
    room: code,
    token,
    onOpen: () => {joining.current=code==="QUICK-PLAY" || code==="QUICK-DEEP";setConnected(true);},
    onClose: () => setConnected(false),
    onMessage: (e) => {
      const msg = JSON.parse(e.data) as ServerMessage;
      if (msg.type === "state") {
        if(joining.current){
          joining.current=false;
          const game=msg.view.game;
          if(msg.view.mySeatId && game && (code==="QUICK-DEEP")!==(game.bb===deepTable.bb)){
            setRestored((en?"Rejoined your previous table: ":"Вернулись за прежний стол ")+game.sb+"/"+game.bb);
          }
          if(!msg.view.mySeatId && !msg.view.waitingForSeat) send({type:"sit",name:savedName() || "P"+crypto.randomUUID().slice(0,3).toUpperCase()});
        }
        applyRoomView(msg.view);
      }
      else {
        setError(msg.message);
        setTimeout(() => setError(null), 3500);
      }
    },
  });
  const send = useCallback((m: ClientMessage) => transmit(JSON.stringify(m)), [transmit]);

  useEffect(() => {
    enterRoom(send);
    void checkJevAsync();
  }, [enterRoom, checkJevAsync, send]);

  return <>
    {error && <div role="alert" className="notice">{error}</div>}
    {!error && restored && <div role="status" className="notice">{restored}</div>}
    <TableScreen
      leave={afterHand=>send({type:"leave",afterHand})}
      connected={connected && !!room}
      management={room && connected ? <RoomPanel send={send}/> : <span>Подключение…</span>}
    />
  </>;
}
