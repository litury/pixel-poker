"use client";
import {gamePlatform} from "@/lib/platform";
import {readProfile} from "@/lib/training";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {impact} from "@/components/platform";
import {createPortal} from "react-dom";
import {count,disableMetrics,track} from "@/lib/analytics";
import {configureAudio,cue,endPreview,initialMix,pauseAudio,playVoice,setScene,stopVoice,unlockAudio,type Mix} from "./audio";
import {usePathname} from "next/navigation";
import {useLanguageChoice,useText} from "@/components/locale";
import {changeLanguage,choices} from "@/lib/language";

export const LivePanel=createContext<ReactNode>(null);

const icons = {
  exit:"M1 1h9v4H8V3H3v10h5v-2h2v4H1zM6 7h6V5h1v1h1v1h1v2h-1v1h-1v1h-1V9H6z",
  smile:"M3 1h10v2h2v10h-2v2H3v-2H1V3h2zM3 3v10h10V3zM5 5h2v2H5zM9 5h2v2H9zM5 9h2v1h2V9h2v2H9v1H7v-1H5z",
  pause:"M3 2h4v12H3zM9 2h4v12H9z",
  arrow:"M4 2h3v2h2v2h2v1h2v2h-2v1H9v2H7v2H4v-3h2V9h2V7H6V5H4z",
  duel:"M1 1h4v2h2v2h2V3h2V1h4v4h-2v2h-2v2h2v2h2v2h-2v2h-2v-2H9v-2H7v2H5v2H3v-2H1v-2h2V9h2V7H3V5H1zM7 7v2h2V7z",
  trophy:"M4 1h8v1h4v5h-2v2h-3v1H9v3h3v2H4v-2h3v-3H5V9H2V7H0V2h4zM2 4v2h1v1h1V4zm10 0v3h1V6h1V4z",
  book:"M0 2h6v1h4V2h6v12h-6v1H6v-1H0zM2 4v8h4v1h1V5H6V4zm12 0h-4v1H9v8h1v-1h4z",
  chart:"M1 9h3v6H1zM6 5h3v10H6zM11 1h3v14h-3z",
  sun:"M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2zM6 4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1V5h1z",
  medal:"M2 0h4v2h1v2h2V2h1V0h4v3h-2v2h-1v1h2v2h1v5h-2v2h-2v1H6v-1H4v-2H2V8h1V6h2V5H4V3H2zM7 8v2H5v1h2v2h2v-2h2v-1H9V8z",
  user:"M5 1h6v1h1v5h-2v2H6V7H4V2h1zM4 10h8v1h2v2h1v2H1v-2h1v-2h2z",
  lock:"M5 1h6v2h2v4h2v8H1V7h2V3h2zM5 7h6V4h-1V3H6v1H5zm2 2v4h2V9z",
  check:"M0 7h3v2h2v2h1V9h2V7h2V5h2V3h3v3h-2v2h-2v2H9v2H7v2H4v-2H2v-2H0z",
  clock:"M5 0h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H5v-1H3v-2H1v-2H0V5h1V3h2V1h2zM5 2v1H3v2H2v6h1v2h2v1h6v-1h2v-2h1V5h-1V3h-2V2zM7 4h2v4h3v2H7z",
  cards:"M1 1h9v2H3v9H1zM5 4h10v12H5zM7 6v8h6V6zm2 2h2v1h1v2h-1v1H9v-1H8V9h1z",
  info:"M2 1h12v1h1v12h-1v1H2v-1H1V2h1zM7 3v2h2V3zM6 7v2h1v3h3v-2H9V7z",
  signal:"M1 11h3v3H1zM6 7h3v7H6zM11 2h3v12h-3z",
  voice:"M6 0h4v1h1v7h-1v1H6V8H5V1h1zM2 6h2v3h1v1h6V9h1V6h2v4h-2v2H9v2h2v2H5v-2h2v-2H4v-2H2z",
  vibration:"M4 1h8v14H4zM6 3v9h4V3zM0 5h2v6H0zM14 5h2v6h-2z",
  motion:"M0 3h6v2H0zM2 7h4v2H2zM0 11h6v2H0zM8 2h2v2h2v2h2v1h2v2h-2v1h-2v2h-2v2H8z",
  display:"M0 1h16v12H9v1h3v2H4v-2h3v-1H0zM2 3v8h12V3z",
  star:"M7 0h2v3h1v2h6v2h-2v2h-2v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H2V7H0V5h6V3h1z",
  copy:"M1 0h10v2H3v9H1zM5 4h10v12H5zM7 6v8h6V6z",
  share:"M7 0h2v1h1v1h1v1h1v1h1v2h-2V5h-1V4H9v7H7V4H6v1H5v1H3V4h1V3h1V2h1V1h1zM1 8h4v2H3v4h10v-4h-2V8h4v8H1z",
  sound: "M1 6h3l5-4v12l-5-4H1z M11 5h2v6h-2z M14 3h2v10h-2z",
  mute: "M1 6h3l5-4v12l-5-4H1z M11 6h2v1h1V6h2v2h-1v1h1v2h-2v-1h-1v1h-2V9h1V8h-1z",
  gear: "M6 0h4v2h2V1h2v2h1v2h-1v1h2v4h-2v2h1v2h-2v1h-2v-1h-1v2H6v-2H4v1H2v-2H1v-2h1v-1H0V6h2V4H1V2h2V1h2v1h1z M6 5v1H5v4h1v1h4v-1h1V6h-1V5z",
  play: "M3 1h2v1h2v1h2v1h2v1h2v2h2v2h-2v2h-2v1H9v1H7v1H5v1H3z",
  friends: "M3 2h4v1h1v4H7v1H3V7H2V3h1zM1 9h8v1h1v4H0v-4h1zM10 3h4v1h1v3h-1v1h-4zM11 9h4v1h1v4h-4v-4h-1z",
  back: "M2 7h1V6h1V5h1V4h1V3h2v3h7v4H8v3H6v-1H5v-1H4v-1H3V9H2z",
  history: "M2 1h12v14H2zM4 4v1h8V4zM4 7v1h8V7zM4 10v1h5v-1z",
  close: "M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z",
};
type IconName=keyof typeof icons;
export function Icon({name}: {name:IconName}) {
  return <svg aria-hidden="true" className={"pixel-icon icon-"+name} width="16" height="16" viewBox="0 0 16 16" fill="currentColor" fillRule="evenodd"><path d={icons[name]} /></svg>;
}

const defaults = { sound:true, motion:true, colors:false, crt:true, haptics:true, analytics:false, mix:initialMix };
type Setting = Exclude<keyof typeof defaults,"mix">;
const labels = {sound:"Звук", motion:"Анимации", colors:"Четыре цвета мастей", crt:"Эффект ЭЛТ", haptics:"Вибрация"};
const symbols:Record<keyof typeof labels,IconName>={sound:"sound",motion:"motion",colors:"cards",crt:"display",haptics:"vibration"};
const Context = createContext({options: defaults, toggle: (key: Setting) => {void key;},adjust:(mix:Partial<Mix>,enableSound?:boolean)=>{void mix;void enableSound;}});
export const useArcade = () => useContext(Context);
export function Arcade({children}:{children:ReactNode}) {
  const {en}=useText();
  useEffect(()=>{
    document.documentElement.lang=en?"en":"ru";
    return stopVoice;
  },[en]);
  const [options,setOptions] = useState(defaults);
  const path=usePathname();
  useEffect(()=>{setScene(path==="/solo" || path.startsWith("/room/")?"practice":"menu");},[path]);
  useEffect(() => {
    function restore() {
      try {
        const light=Number(localStorage.getItem("pixel-light"));
        document.documentElement.dataset.light=String([1,2].includes(light) && readProfile().earned.length>=light?light:0);
        const saved = JSON.parse(localStorage.getItem("pixel-settings") || "null");
        if (saved){
          const mix={...initialMix,mode:saved.voice===false?"off":initialMix.mode,...saved.mix};
          for(const channel of ["music","effects","speech"] as const){
            if(!Number.isFinite(mix[channel]) || mix[channel]<0 || mix[channel]>100) mix[channel]=initialMix[channel];
          }
          if(!["off","important","all"].includes(mix.mode)) mix.mode=initialMix.mode;
          delete saved.voice;
          setOptions({...defaults,...saved,mix});
        }
        track("visit");
      } catch {}
    }
    restore();
    window.addEventListener("storage",restore);
    let suspended=false;
    const visibility=()=>pauseAudio(suspended || document.hidden);
    const pause=()=>{suspended=true;visibility()};
    const resume=()=>{suspended=false;visibility()};
    visibility();
    window.addEventListener("pixel-pause",pause);
    window.addEventListener("pixel-resume",resume);
    document.addEventListener("visibilitychange",visibility);
    function activate(event: PointerEvent | KeyboardEvent) {
      if(event instanceof KeyboardEvent && (event.repeat || !["Enter"," "].includes(event.key))) return;
      unlockAudio();
      if (!(event.target instanceof Element) || !event.target.closest("button:enabled,a,summary,input[type=range]")) return;
      if(document.documentElement.dataset.haptics==="on") impact(!!event.target.closest(".actions"));
      if(event.target.closest(".setting,.actions,input,.profile-id button,.skins") || location.pathname==="/playground") return;
      cue(event.target.closest("[aria-label='Закрыть'],.fold-trigger[aria-expanded=true]")?"close":
        event.target.closest("[aria-label='Настройки'],.fold-trigger,.menu-links button,.lobby-menu>button")?"open":"tap");
    }
    document.addEventListener("pointerdown",activate);
    document.addEventListener("keydown",activate);
    return () => {
      window.removeEventListener("pixel-pause",pause);
      window.removeEventListener("pixel-resume",resume);
      document.removeEventListener("visibilitychange",visibility);
      pauseAudio(true);
      window.removeEventListener("storage",restore);
      document.removeEventListener("pointerdown",activate);
      document.removeEventListener("keydown",activate);
    };
  },[]);
  useEffect(() => {
    for (const [key,value] of Object.entries(options)) if(key!=="mix") document.documentElement.dataset[key] = value ? "on" : "off";
    configureAudio(options.sound,options.mix);
  },[options]);
  function save(next:typeof defaults){
    setOptions(next);
    configureAudio(next.sound,next.mix);
    if(next.sound && !options.sound) unlockAudio();
    try {localStorage.setItem("pixel-settings",JSON.stringify(next));} catch {}
  }
  function toggle(key:Setting) {
    const next = {...options,[key]:!options[key]};
    save(next);
    cue(next[key]?"on":"off");
    if(key==="analytics"){
      if(next.analytics) track("visit");
      else disableMetrics();
    }
  }
  function adjust(change:Partial<Mix>,enableSound=false){
    if(options.mix.mode==="off" && change.mode && change.mode!=="off") count("voice_on");
    save({...options,sound:enableSound || options.sound,mix:{...options.mix,...change}});
  }
  return <Context.Provider value={{options,toggle,adjust}}>{children}</Context.Provider>;
}

export function Popup({title,close,children,menu=false,back}:{title:string;close:()=>void;children:ReactNode;menu?:boolean;back?:()=>void}) {
  const {t}=useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const timer=useContext(LivePanel);
  const live=!!timer;
  const [leaving,leave]=useState(false);
  const marker=useId();
  useEffect(()=>{
    if(!menu || live) return;
    const element=dialog.current!;
    const url=location.href;
    const token=marker+":"+performance.now();
    const frame=requestAnimationFrame(()=>history.pushState({pixelPanel:token},"",url));
    const pop=()=>{
      if(location.href===url && history.state?.pixelPanel!==token) element.dispatchEvent(new Event("cancel",{cancelable:true}));
    };
    window.addEventListener("popstate",pop);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate",pop);
      if(location.href===url && history.state?.pixelPanel===token) history.back();
    };
  },[menu,live,marker]);
  const dismiss=()=>{
    if(!menu || live || !motionEnabled()) return close();
    leave(true);
  };
  useEffect(()=>{
    if(!leaving) return;
    const timeout=setTimeout(close,140);
    return ()=>clearTimeout(timeout);
  },[leaving,close]);
  useEffect(() => {
    const element = dialog.current!;
    if(live){
      for(const other of document.querySelectorAll<HTMLDialogElement>("dialog.live-panel[open]")){
        if(other!==element) other.dispatchEvent(new Event("cancel"));
      }
      element.show();
      element.querySelector("button")?.focus();
    }else element.showModal();
    window.dispatchEvent(new Event("pixel-navigation"));
    return () => {
      element.close();
      window.dispatchEvent(new Event("pixel-navigation"));
    };
  },[live]);
  const panel=<dialog ref={dialog} aria-label={title} className={"frame popup"+(live?" live-panel":menu?" menu-popup":"")+(leaving?" leaving":"")} onCancel={event=>{event.preventDefault();dismiss()}} onKeyDown={event=>{
    if(live && event.key==="Escape") close();
  }} onClick={event => {
    if (event.target === dialog.current) dismiss();
  }}>
    <div className="popup-body">
      <header>{back && <button className="square panel-back" aria-label={t("Назад")} onClick={back}><Icon name="back"/></button>}<h2>{title}</h2>{timer}<button className="square" aria-label={t("Закрыть")} onClick={dismiss}><Icon name="close"/></button></header>
      {children}
      {menu && !live && <div className="popup-return">
        <button className="key" onClick={back??dismiss}><Icon name={back?"back":"close"}/>{t(back?"Назад":"Закрыть")}</button>
      </div>}
    </div>
  </dialog>;
  return live?createPortal(panel,document.body):panel;
}

function motionEnabled(){
  return document.documentElement.dataset.motion!=="off" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Disclosure({label,icon,count,children,open:external,onToggle,initial=false}:{label:string;icon:IconName;count?:string;children:ReactNode;open?:boolean;onToggle?:()=>void;initial?:boolean}){
  const [expanded,expand]=useState(initial);
  const open=external??expanded;
  const id=useId();
  const box=useRef<HTMLDivElement>(null);
  const previous=useRef(open);
  useEffect(()=>{
    const opened=open && !previous.current;
    previous.current=open;
    if(!opened) return;
    const timeout=setTimeout(()=>{
      const element=box.current;
      if(!element) return;
      const dialog=element.closest("dialog");
      if(dialog){
        const header=dialog.querySelector("header")?.offsetHeight??0;
        const offset=element.getBoundingClientRect().top-dialog.getBoundingClientRect().top-header;
        if(offset<0 || offset+header+element.offsetHeight>dialog.clientHeight){
          dialog.scrollBy({top:offset-6,behavior:motionEnabled()?"smooth":"instant"});
        }
        return;
      }
      const rect=element.getBoundingClientRect();
      if(rect.bottom>innerHeight || rect.top<0) element.scrollIntoView({block:rect.height>innerHeight?"start":"nearest",behavior:motionEnabled()?"smooth":"instant"});
    },motionEnabled()?210:0);
    return ()=>clearTimeout(timeout);
  },[open]);
  return <div ref={box} className="foldout">
    <button type="button" className="fold-trigger" aria-expanded={open} aria-controls={id} onClick={()=>{
      if(!open && matchMedia("(max-width:760px), (max-height:600px)").matches){
        const group=box.current?.parentElement;
        if(group?.querySelector(":scope > .tempo-options,:scope > .foldout .mixer")){
          group.querySelectorAll<HTMLButtonElement>(':scope > .foldout > .fold-trigger[aria-expanded="true"]').forEach(button=>button.click());
        }
      }
      if(onToggle) onToggle();
      else expand(!expanded);
    }}>
      <Icon name={icon}/><span>{label}</span>{count && <small>{count}</small>}<Icon name="arrow"/>
    </button>
    <div id={id} className="fold-track" inert={!open}><div><div className="fold-content">{children}</div></div></div>
  </div>;
}

export function Segments({labels,index,select,label}:{labels:string[];index:number;select:(index:number)=>void;label:string}){
  return <div className="segments" role="group" aria-label={label}>
    {index>=0 && <span aria-hidden style={{width:100/labels.length+"%",transform:"translateX("+index*100+"%)"}}/>}
    {labels.map((title,position)=><button type="button" key={title} aria-pressed={index===position} onClick={()=>select(position)}>{title}</button>)}
  </div>;
}

export function Controls({children}:{children?:React.ReactNode}={}) {
  const {options,toggle,adjust} = useArcade();
  const {t,en}=useText();
  const language=useLanguageChoice();
  const modes=[
    {key:"off",label:en?"Text":"Текст",hint:en?"Tips appear without voice.":"Подсказки без озвучки."},
    {key:"important",label:en?"Key":"Важное",hint:en?"Voice for close calls and big bets.":"Голос при сложном выборе и крупных ставках."},
    {key:"all",label:en?"Always":"Всегда",hint:en?"Voice on every turn.":"Тренер говорит на каждом ходу."},
  ] as const;
  const hint=modes.find(mode=>mode.key===options.mix.mode)?.hint;
  const channels={music:"Музыка",effects:"Эффекты",speech:"Голос"};
  const [open,setOpen] = useState(false);
  useEffect(()=>{if(open) return endPreview;},[open]);
  return <>
    <button className="square" aria-label={t("Звук")} aria-pressed={options.sound} onClick={()=>toggle("sound")}><Icon name={options.sound?"sound":"mute"}/></button>
    <button className="square" aria-label={t("Настройки")} onClick={()=>setOpen(true)}><Icon name="gear"/></button>
    {open && <Popup menu title={t("Настройки")} close={()=>setOpen(false)}>
      <Segments label={t("Язык")} labels={[t("Авто"),"Русский","English"]} index={choices.indexOf(language)} select={index=>changeLanguage(choices[index])}/>
      {children}
      <div>{(Object.keys(labels) as (keyof typeof labels)[]).filter(key=>key!=="haptics" || "vibrate" in navigator || gamePlatform()==="telegram").map(key=><button className="setting" key={key} aria-pressed={options[key]} onClick={()=>toggle(key)}>
        <Icon name={symbols[key]}/>{t(labels[key])}<span className="lever" aria-hidden/>
      </button>)}</div>
      <Disclosure label={t("Звук и голос")} icon="voice">
        <div className="mixer">
          {(Object.keys(channels) as (keyof typeof channels)[]).map(channel=><label key={channel}>
            {t(channels[channel])}<input type="range" min="0" max="100" step="1" aria-label={t(channels[channel])} aria-valuetext={options.mix[channel]+"%"} value={options.mix[channel]}
              onChange={event=>adjust({[channel]:Number(event.target.value)})} onPointerUp={()=>{if(channel==="effects")cue("turn")}}/>
            <output>{options.mix[channel]}%</output>
          </label>)}
          <div className="voice-settings">
            <strong>{t("Озвучка тренера")}</strong>
            <div className="voice-modes" role="group" aria-label={t("Озвучка тренера")}>
              {modes.map(mode=><button type="button" key={mode.key} aria-pressed={options.mix.mode===mode.key}
                onClick={()=>adjust({mode:mode.key})}>{mode.label}</button>)}
            </div>
            <small role="status">{!options.sound?t("Включите «Звук», чтобы услышать тренера."):!options.mix.speech?t("Увеличьте громкость голоса."):hint}</small>
          </div>
          <button type="button" className="key" disabled={!options.sound || !options.mix.speech} onClick={()=>void playVoice("preview-0",true)}><Icon name="play"/>{t("Пример голоса")}</button>
        </div>
      </Disclosure>
    </Popup>}
  </>;
}
