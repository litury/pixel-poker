import {useEffect,useState} from "react";
import type {Replay} from "@/store/game";
import {Icon} from "@/components/arcade";
import {describeMove,stages} from "./TableTools";
import {Faces} from "./ReviewTools";

export function Playback({data}:{data:Replay}){
  const [step,seek]=useState(0);
  const [playing,play]=useState(false);
  const end=data.moves.length;
  const event=data.moves[step];
  const count=event?{preflop:0,flop:3,turn:4,river:5,showdown:5}[event.street]:5;
  useEffect(()=>{
    if(!playing || step===end) return;
    const timer=setTimeout(()=>seek(step+1),1100);
    return ()=>clearTimeout(timer);
  },[playing,step,end]);
  return <div className="playback">
    <Faces hole={data.hole} board={data.board.slice(0,count)}/>
    <div className="replay-caption"><small>{event?stages[event.street]:"Итог"}</small><small>{step+1}/{end+1}</small></div>
    <p>{event?<>{data.names[event.playerId]} · {describeMove(event)} <b>Банк {event.potAfter}</b></>:data.paid.join(" · ")}</p>
    <input type="range" aria-label="Ход повтора" min={0} max={end} value={step} style={{backgroundSize:step*100/end+"% 6px,100% 10px"}} onChange={event=>{play(false);seek(Number(event.target.value));}}/>
    <div className="review-buttons">
      <button className="square" disabled={!step} onClick={()=>{play(false);seek(step-1)}} aria-label="Предыдущий ход"><Icon name="arrow"/></button>
      <button className="key mint" onClick={()=>{if(step===end) seek(0);play(step===end || !playing)}}><Icon name={playing && step!==end?"pause":"play"}/>{step===end?"Сначала":playing?"Пауза":"Повтор"}</button>
      <button className="square" disabled={step===end} onClick={()=>{play(false);seek(step+1)}} aria-label="Следующий ход"><Icon name="arrow"/></button>
    </div>
  </div>;
}
