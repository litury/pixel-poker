import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {useShallow} from "zustand/react/shallow";
import {Icon} from "@/components/arcade";
import {useText} from "@/components/locale";
import {useGame} from "@/store/game";
import {positionName,type ActionEvent} from "@/lib/game";
import {positions} from "@/lib/coach/preflop";
import {describeMove,stages} from "./TableTools";

export type FeedPanel="log"|"emotes"|null;

function useMoves(){
  const {en,t,playerName}=useText();
  const [game,room,heroId]=useGame(useShallow(state=>[state.game!,state.room,state.heroId] as const));
  function name(event:ActionEvent){
    const player=game.players.find(entry=>entry.id===event.playerId);
    return event.playerId===heroId?t("Вы"):player && playerName(player,room);
  }
  return {game,room,heroId,en,t,name};
}

export function MoveFeed({navigation,panel,select,leaving}:{navigation:ReactNode;panel:FeedPanel;select:(panel:FeedPanel)=>void;leaving:boolean}){
  const {game,room,heroId,en,t,name}=useMoves();
  const [solo,paused,togglePause,react]=useGame(useShallow(state=>[
    state.kind==="solo",state.manualPause,state.togglePause,state.react,
  ] as const));
  const canReact=room?.mySeatId && game.handOver && room.reactions?.[heroId]===undefined && game.players.some(player=>player.id===heroId);
  const recent=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!panel) return;
    function outside(event:Event){
      if(event.target instanceof Element && !event.target.closest(".move-log,.move-feed")) select(null);
    }
    function escape(event:KeyboardEvent){
      if(event.key!=="Escape" || document.querySelector("dialog[open]")) return;
      select(null);
      recent.current?.focus();
    }
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("focusin",outside);
      document.removeEventListener("keydown",escape);
    };
  },[panel,select]);
  const size=game.history.length;
  const reactions=canReact && panel==="emotes";
  const warning=room?.missedTurn && !game.handOver && game.players[game.toAct]?.id===heroId;
  return <div className="move-feed">
    {solo && <button className="tempo" aria-label={t(paused?"Продолжить":"Пауза")} onClick={togglePause}><Icon name={paused?"play":"pause"}/></button>}
    {room?.mySeatId && (canReact?<button className="tempo" aria-label={en?"Reactions":"Реакции"} aria-expanded={!!reactions}
      onClick={()=>select(reactions?null:"emotes")}><Icon name="smile"/></button>:
      <span className="hand-index" title={en?"Hand":"Раздача"}>№{game.handNumber}</span>)}
    {reactions?<div className="emote-keys">{(en?["Nice!","Wow!","GG"]:["Класс!","Ого!","GG"]).map((label,index)=>
      <button key={label} onClick={()=>{select(null);react(index)}}>{label}</button>)}</div>:
      <button ref={recent} className="recent" aria-expanded={panel==="log"} aria-label={t("Ходы раздачи")}
        onClick={()=>{
          document.querySelector<HTMLButtonElement>(".game-shell .wager .cancel")?.click();
          select(panel==="log"?null:"log");
        }}>
        {game.history.slice(-3).map((event,index)=><span key={Math.max(0,size-3)+index}><span>{name(event)}</span><b>{describeMove(event,en)}</b></span>)}
        <small><Icon name={panel==="log"?"close":"history"}/>{size}</small>
      </button>}
    {warning && <span className="leaving-note" role="status">{en?"Next timeout loses duel":"Ещё пропуск и вы проиграете"}</span>}
    {leaving && !reactions && <span className="leaving-note" role="status">{en?"Leaving after this hand":"Выход после раздачи"}</span>}
    {navigation}
  </div>;
}

export function MoveLog({close}:{close:()=>void}){
  const {game,heroId,en,t,name}=useMoves();
  const seat=game.players.findIndex(player=>player.id===heroId);
  const position=seat>=0?positionName(game,seat):"";
  const list=useRef<HTMLDivElement>(null);
  const [reading,read]=useState<number|null>(null);
  const size=game.history.length;
  useLayoutEffect(()=>{
    if(list.current && reading===null) list.current.scrollTop=list.current.scrollHeight;
  },[size,reading]);
  return <section className="move-log" aria-label={t("Ходы раздачи")}>
    <div ref={list} tabIndex={0} onScroll={event=>{
      const {scrollHeight,scrollTop,clientHeight}=event.currentTarget;
      read(scrollHeight-scrollTop-clientHeight<4?null:reading??size);
    }}>
      <strong>№{game.handNumber} · {position?en?position:positions[position]:t("Наблюдение")}</strong>
      {game.history.map((event,index)=><div key={index}>
        {event.street!==game.history[index-1]?.street && <small>{t(stages[event.street])}</small>}
        <p><span>{name(event)}</span><b>{describeMove(event,en)}</b><span>{t("Банк")} {event.potAfter}</span></p>
      </div>)}
    </div>
    <button aria-label={t("Закрыть")} onClick={close}><Icon name="close"/></button>
    {reading!==null && reading<size && <button className="unread" aria-label={en?"Latest moves":"Новые ходы"} onClick={()=>read(null)}>+{size-reading} ↓</button>}
  </section>;
}
