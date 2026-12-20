import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {useShallow} from "zustand/react/shallow";
import {positionName,type ActionEvent} from "@/lib/game";
import {TURN_SECONDS} from "@/lib/room/protocol";
import {useGame} from "@/store/game";
import {Disclosure,Segments} from "@/components/arcade";
import {positions} from "@/lib/coach/preflop";
import {handClass} from "@/lib/poker/ranges";
import {RANKS} from "@/lib/poker/cards";
import {cue} from "@/components/arcade/audio";
import {useText} from "@/components/locale";

type Settings={blinds:boolean;timer:boolean;foldLeft:boolean};
const defaults:Settings={blinds:false,timer:true,foldLeft:false};
export const TableOptions=createContext(defaults);
export function useTableOptions(){
  const [settings,set]=useState(()=>{
    try{
      const data=JSON.parse(localStorage.getItem("pixel-table")??"null");
      if(data) return {blinds:data.blinds===true,timer:data.timer!==false,foldLeft:data.foldLeft===true};
    }catch{}
    return defaults;
  });
  function toggle(key:keyof Settings){
    const updated={...settings,[key]:!settings[key]};
    set(updated);
    try{localStorage.setItem("pixel-table",JSON.stringify(updated));}catch{}
  }
  return {settings,toggle};
}

export function TableSettings({toggle}:{toggle:(key:keyof Settings)=>void}){
  const {t}=useText();
  const [kind,botDelayMs,setTempo]=useGame(useShallow(state=>[
    state.kind,state.botDelayMs,state.setTempo,
  ] as const));
  const settings=useContext(TableOptions);
  const delays=[1550,900,440,0];
  return <Disclosure label={t("За столом")} icon="cards" initial>
    <button className="setting" aria-pressed={settings.foldLeft} onClick={()=>toggle("foldLeft")}>
      <span>{t("Сброс слева")}<small>{settings.foldLeft?[t("Сброс"),t("Колл"),t("Рейз")].join(" · "):[t("Рейз"),t("Колл"),t("Сброс")].join(" · ")}</small></span>
      <span className="lever" aria-hidden/>
    </button>
    <button className="setting" aria-pressed={settings.blinds} onClick={()=>toggle("blinds")}>{t("Стеки в больших блайндах")}<span className="lever"/></button>
    {kind==="solo" && <>
      <button className="setting" aria-pressed={settings.timer} onClick={()=>toggle("timer")}><span>{t("Таймер тренировки")}<small>{t("15 секунд, без автопаса")}</small></span><span className="lever"/></button>
      <div className="tempo-options"><Segments label={t("Темп ботов")} labels={["Медленно","Обычно","Быстро","По шагам"].map(t)} index={delays.indexOf(botDelayMs)} select={index=>setTempo(delays[index])}/></div>
    </>}
  </Disclosure>;
}

const verbs={fold:"пас",call:"колл",check:"чек",raise:"рейз до",bet:"ставка",allin:"олл-ин",sb:"МБ",bb:"ББ"};
export const stages={preflop:"Префлоп",flop:"Флоп",turn:"Тёрн",river:"Ривер",showdown:"Вскрытие"};
const englishVerbs={fold:"fold",call:"call",check:"check",raise:"raise to",bet:"bet",allin:"all-in",sb:"SB",bb:"BB"};
export function describeMove(event:ActionEvent,en=false){
  const amount=event.type==="call"?event.added:event.to;
  return (en?englishVerbs:verbs)[event.type]+(event.added?" "+amount:"");
}

export function pocketName(hole:number[],translate:(text:string)=>string){
  const cls=handClass(hole[0],hole[1]);
  if(cls.length===2) return translate("Пара")+" "+cls.replaceAll("T","10");
  const suited=cls.endsWith("s");
  if(suited && RANKS.indexOf(cls[0])-RANKS.indexOf(cls[1])===1) return translate("Одномастная связка");
  return translate(suited?"Одномастные":"Разномастные");
}

export function TurnMeter({deadline,paused}:{deadline?:number|null;paused:boolean}){
  const skew=useGame(state=>state.clockSkew);
  const [left,setLeft]=useState(()=>deadline?deadline-Date.now()-skew:15000);
  useEffect(()=>{
    if(paused) return;
    let previous=Date.now();
    const clock=setInterval(()=>{
      const now=Date.now();
      const elapsed=now-previous;
      previous=now;
      setLeft(value=>Math.max(0,deadline?deadline-now-skew:value-elapsed));
    },150);
    return ()=>clearInterval(clock);
  },[deadline,paused,skew]);
  const seconds=Math.ceil(Math.max(0,left)/1000);
  useEffect(()=>{if(!deadline && seconds===5) cue("warning");},[seconds,deadline]);
  const fraction=Math.min(1,Math.max(0,left)/(deadline?TURN_SECONDS*1000:15000));
  return <span role="timer" aria-label={"Осталось секунд: "+seconds} className={"turn-meter "+(seconds<=5?"last":fraction<=.5?"soon":"")}>
    <i hidden={!fraction} style={{width:fraction*100+"%"}}/>
    <b>{seconds}с</b>
  </span>;
}

export function MoveFeed({navigation}:{navigation:ReactNode}){
  const {en,t,playerName}=useText();
  const [game,heroId,kind,manualPause,togglePause,room,react]=useGame(useShallow(state=>[
    state.game,state.heroId,state.kind,state.manualPause,state.togglePause,
    state.room,state.react,
  ] as const));
  const [open,expand]=useState(false);
  if(!game) return null;
  const seat=game.players.findIndex(player=>player.id===heroId);
  const position=seat>=0?positionName(game,seat):"";
  const name=(event:ActionEvent)=>{
    const player=game.players.find(entry=>entry.id===event.playerId);
    return event.playerId===heroId?t("Вы"):player && playerName(player,room);
  };
  return <div className="move-feed">
    {room?.mySeatId && game.handOver && room.reactions?.[heroId]===undefined && game.players.some(player=>player.id===heroId) &&
      <div className="emote-keys">{["Класс!","Ого!","GG"].map((label,index)=><button key={label} onClick={()=>react(index)}>{label}</button>)}</div>}
    {kind==="solo" && <button className="tempo" aria-label={t(manualPause?"Продолжить":"Пауза")} onClick={togglePause}>{manualPause?"▶":"Ⅱ"}</button>}
    <button className="recent" aria-expanded={open} aria-label={t("Ходы раздачи")} onClick={()=>expand(!open)}>
      {game.history.slice(-3).map((event,index)=><span key={index}>{name(event)} <b>{describeMove(event,en)}</b></span>)}
      <i aria-hidden/>
    </button>
    {navigation}
    {open && <div className="move-log">
      <strong>№{game.handNumber} · {position?en?position:positions[position]+" ("+position+")":t("Наблюдение")}</strong>
      <div key={game.history.length} ref={node=>{if(node) node.scrollTop=node.scrollHeight;}}>
        {game.history.map((event,index)=><div key={index}>
          {event.street!==game.history[index-1]?.street && <small>{t(stages[event.street])}</small>}
          <p>{name(event)} · {describeMove(event,en)} <b>{t("Банк")} {event.potAfter}</b></p>
        </div>)}
      </div>
    </div>}
  </div>;
}
