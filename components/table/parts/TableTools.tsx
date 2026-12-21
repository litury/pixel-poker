import {createContext,useContext,useEffect,useRef,useState} from "react";
import {useShallow} from "zustand/react/shallow";
import type {ActionEvent} from "@/lib/game";
import {TURN_SECONDS} from "@/lib/room/protocol";
import {useGame} from "@/store/game";
import {Disclosure,Segments} from "@/components/arcade";
import {handClass} from "@/lib/poker/ranges";
import {RANKS} from "@/lib/poker/cards";
import {cue,foley} from "@/components/arcade/audio";
import {useText} from "@/components/locale";
import {impact} from "@/components/platform";

type Settings={blinds:boolean;timer:boolean;foldLeft:boolean;fastFold:boolean};
const defaults:Settings={blinds:false,timer:true,foldLeft:false,fastFold:false};
export const TableOptions=createContext(defaults);
export function useTableOptions(){
  const [settings,set]=useState(()=>{
    try{
      const data=JSON.parse(localStorage.getItem("pixel-table")??"null");
      if(data) return {blinds:data.blinds===true,timer:data.timer!==false,foldLeft:data.foldLeft===true,fastFold:data.fastFold===true};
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
      <button className="setting" aria-pressed={settings.fastFold} onClick={()=>toggle("fastFold")}>
        <span>{t("Быстрый сброс")}<small>{t("После сброса сразу раздать новые карты")}</small></span><span className="lever"/>
      </button>
      <button className="setting" aria-pressed={settings.timer} onClick={()=>toggle("timer")}><span>{t("Таймер тренировки")}<small>{t("15 с · Авточек или пас · Без XP за пропуск")}</small></span><span className="lever"/></button>
      <div className="tempo-options"><Segments label={t("Темп ботов")} labels={["Медленно","Обычно","Быстро","По шагам"].map(t)} index={delays.indexOf(botDelayMs)} select={index=>setTempo(delays[index])}/></div>
    </>}
  </Disclosure>;
}

const verbs={fold:"пас",call:"колл",check:"чек",raise:"рейз до",bet:"ставка",allin:"олл-ин",sb:"МБ",bb:"ББ"};
export const stages={preflop:"Префлоп",flop:"Флоп",turn:"Тёрн",river:"Ривер",showdown:"Вскрытие"};
const englishVerbs={fold:"fold",call:"call",check:"check",raise:"raise to",bet:"bet",allin:"all-in",sb:"SB",bb:"BB"};
export function describeMove(event:ActionEvent,en=false){
  if(event.timedOut) return event.type==="check"?(en?"Auto-check":"Авточек"):(en?"Auto-fold":"Автопас");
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

export function TurnMeter({deadline,paused,mine,hand,step}:{deadline?:number|null;paused:boolean;mine:boolean;hand:number;step:number}){
  const {en}=useText();
  const sounded=useRef(6);
  const skew=useGame(state=>state.clockSkew);
  const duration=useGame(state=>(state.room?.turnSeconds??TURN_SECONDS)*1000);
  const [left,setLeft]=useState(()=>deadline?deadline-Date.now()-skew:duration);
  const finished=!deadline && left===0;
  useEffect(()=>{
    if(paused || finished) return;
    let previous=Date.now();
    const clock=setInterval(()=>{
      const now=Date.now();
      const elapsed=now-previous;
      previous=now;
      if(!deadline && (document.hidden || document.querySelector("dialog[open]"))) return;
      setLeft(value=>Math.max(0,deadline?deadline-now-skew:value-elapsed));
    },150);
    return ()=>clearInterval(clock);
  },[deadline,paused,skew,finished]);
  useEffect(()=>{
    if(finished && mine && !paused) useGame.getState().expireTurn(hand,step);
  },[finished,mine,paused,hand,step]);
  const seconds=Math.ceil(Math.max(0,left)/1000);
  useEffect(()=>{
    if(!mine || paused || seconds>=sounded.current || seconds===0) return;
    sounded.current=seconds;
    if(document.hidden) return;
    if(seconds===3 && document.documentElement.dataset.haptics==="on") impact(false);
    if(seconds===5){
      if(!deadline) cue("warning");
    }else foley("fuse");
  },[seconds,deadline,mine,paused]);
  const fraction=Math.min(1,Math.max(0,left)/duration);
  return <span role="timer" aria-label={en?seconds+" seconds left":"Осталось секунд: "+seconds} className={"turn-meter "+(seconds<=5?"last":fraction<=.5?"soon":"")+(paused?" paused":"")+(!seconds?" spent":"")}>
    <span className="cord" aria-hidden><i style={{width:fraction*100+"%"}}/></span>
    <b>{seconds}{en?"s":"с"}</b>
  </span>;
}
