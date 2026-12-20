import {useState,useEffect} from "react";
import {useShallow} from "zustand/react/shallow";
import {useGame} from "@/store/game";

const NEXT_HAND_MS=2600;
const DECISION_MS=2350;
const BOT_MS=700;

export function useAutoPlay(connected:boolean,ranked:boolean,blocked:boolean){
  const [game,heroId,room,kind,setAutoPlay,advice,mode,coachOn,suspended,manualPause,botDelayMs]=useGame(useShallow(state=>[
    state.game,state.heroId,state.room,state.kind,state.setAutoPlay,
    state.advice,state.mode,state.coachOn,state.suspended,state.manualPause,
    state.botDelayMs,
  ] as const));
  const [requested,changeAuto]=useState(false);
  function setAuto(on:boolean){
    if(room) setAutoPlay(on);
    changeAuto(on);
  }
  const [wasConnected,setConnected]=useState(connected);
  if(connected!==wasConnected){
    setConnected(connected);
    changeAuto(false);
  }
  const confirmed=room?.seats.find(seat=>seat?.seatId===heroId)?.auto;
  const enabled=requested && !ranked && connected && (room?coachOn && !!confirmed:mode==="coach");
  const online=kind==="room";
  useEffect(()=>{
    if(!requested || !online) return;
    const stop=()=>{if(document.hidden){changeAuto(false);setAutoPlay(false);}};
    document.addEventListener("visibilitychange",stop);
    return ()=>document.removeEventListener("visibilitychange",stop);
  },[requested,online,setAutoPlay]);
  const hand=game?.handNumber;
  const step=game?.history.length;
  const over=game?.handOver;
  const mine=game?.players[game.toAct]?.id===heroId;
  useEffect(()=>{
    if(!enabled || suspended || manualPause || blocked || !hand) return;
    const solo=kind==="solo";
    if(over ? !solo : mine ? !advice || advice.step!==step : !solo || botDelayMs!==0) return;
    const timer=setTimeout(()=>{
      const state=useGame.getState();
      const current=state.game;
      if(!current || state.kind!==kind || current.handNumber!==hand || current.history.length!==step ||
        state.suspended || state.manualPause || state.heroId!==heroId) return;
      if(!solo && !state.room?.seats.some(seat=>seat?.seatId===heroId && seat.auto && seat.coached)) return;
      if(document.hidden || document.querySelector("dialog[open]")){
        changeAuto(false);
        if(!solo) setAutoPlay(false);
        return;
      }
      if(current.handOver && solo) state.startHand();
      else if(current.players[current.toAct]?.id!==heroId && solo) state.nextBot();
      else if(advice && state.advice===advice && current.players[current.toAct]?.id===heroId){
        const best=advice.menu.find(option=>option.id===advice.decision.choice);
        if(best) state.humanAct(best.action,best.id,true);
        else {changeAuto(false);if(!solo) setAutoPlay(false);}
      }
    },over?NEXT_HAND_MS:mine?DECISION_MS:BOT_MS);
    return ()=>clearTimeout(timer);
  },[enabled,suspended,manualPause,blocked,hand,step,over,kind,mine,advice,botDelayMs,heroId,setAutoPlay]);
  return {enabled,setAuto};
}
