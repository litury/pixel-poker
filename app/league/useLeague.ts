import {useCallback,useEffect,useState} from "react";
import {useRoomSocket} from "@/components/roomSocket";
import {useArcade} from "@/components/arcade";
import type {ClientMessage} from "@/lib/room/protocol";
import {division,LEAGUE,type LeagueMessage,type LeagueView,type Rank} from "@/lib/room/league";
import {portraitSlot} from "@/components/platform/portrait";
import {useGame} from "@/store/game";
import {track} from "@/lib/analytics";
import {cue,setScene} from "@/components/arcade/audio";

export function useLeague(token:string){
  const {options}=useArcade();
  const [change,setChange]=useState(0);
  const [dismissed,dismiss]=useState(false);
  const [played,markPlayed]=useState(false);
  const [view,update]=useState<LeagueView>();
  const [selected,selectPlayer]=useState<Rank>();
  useEffect(()=>{
    const resetSelection=()=>selectPlayer(undefined);
    window.addEventListener("popstate",resetSelection);
    window.addEventListener("pageshow",resetSelection);
    return ()=>{
      window.removeEventListener("popstate",resetSelection);
      window.removeEventListener("pageshow",resetSelection);
    };
  },[]);
  const [online,connect]=useState(false);
  const [error,warn]=useState("");
  const transmit=useRoomSocket({
    room:LEAGUE,token,
    onOpen:()=>connect(true),onClose:()=>connect(false),
    onMessage(event) {
      const data=JSON.parse(event.data);
      if(data.type==="error") return warn(data.message);
      if(data.type!=="league") return;
      if(view && data.visibilityRevision!==view.visibilityRevision) selectPlayer(undefined);
      if(data.table && !view?.table){
        markPlayed(true);
        if(location.hash==="#friends") {
          window.history.replaceState(window.history.state,"",location.pathname+location.search);
          window.dispatchEvent(new Event("hashchange"));
        }
        dismiss(false);
        useGame.getState().enterRoom(sendMove);
        selectPlayer(undefined);
        setChange(0);
        track("duel");
        cue("match");
      }
      if(data.result && view?.table){
        if(data.finalHand) useGame.getState().applyRoomView({...view.table,game:data.finalHand,turnDeadline:null});
        if(options.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) setChange(data.result.delta);
        track("duel_end");
        const promoted=data.me.rating>view.me!.rating && division(data.me.rating)!==division(view.me!.rating);
        cue(promoted?"promotion":data.result.score===1?"duelWin":data.result.score===0?"loss":"split");
      }
      if(data.table) useGame.getState().applyRoomView(data.table);
      update(data);
    }
  });
  const send=useCallback((message:LeagueMessage)=>{
    if(message.type==="queue") track("queue");
    warn("");
    transmit(JSON.stringify(message.type==="queue"?{...message,avatar:portraitSlot()}:message));
  },[transmit]);
  const inMatch=!!view?.table;
  useEffect(()=>{setScene(inMatch?"duel":"menu")},[inMatch]);
  function sendMove(message:ClientMessage){
    if(message.type==="act" || message.type==="react" || message.type==="coach" || message.type==="auto") send(message);
  }
  return {change,dismissed,dismiss,played,view,selected,selectPlayer,online,error,warn,send,inMatch};
}
