"use client";
import {useShallow} from "zustand/react/shallow";
import {useText} from "@/components/locale";
import Link from "next/link";
import {useContext,useEffect,useRef,useState,type MouseEvent} from "react";
import {TableOptions} from "./TableTools";
import {legalActions,pot,type GameState} from "@/lib/game";
import {useArcade} from "@/components/arcade";
import {impact} from "@/components/platform";
import {actionMenu} from "@/lib/poker/spot";
import {useGame} from "@/store/game";
import {SERIES_LENGTH} from "@/lib/training";
import {ChipStack} from "./ChipStack";
import {autoDelay} from "../useAutoPlay";

export function actionTitle(label:string) {
  return label.replace(/fold/i,"Сброс").replace(/check/i,"Чек").replace(/call/i,"Колл").replace(/raise to/i,"Рейз до").replace(/bet/i,"Ставка").replace(/all-in/i,"Олл-ин");
}

export function Countdown({deadline}:{deadline:number}) {
  const skew = useGame(state=>state.clockSkew);
  const [seconds,setSeconds]=useState<number>();
  useEffect(()=>{
    const update=()=>setSeconds(Math.max(0,Math.ceil((deadline-Date.now()-skew)/1000)));
    update();
    const timer=setInterval(update,250);
    return ()=>clearInterval(timer);
  },[deadline,skew]);
  return <b role="timer" className={seconds!=null && seconds<=8?"urgent":"text-brass"}> {seconds??"…"} с</b>;
}

function TakeOver({action,stop,delay}:{action:string;stop:()=>void;delay?:keyof typeof autoDelay}){
  return <button className="key mint next-hand take-control" data-delay={delay} style={{animationDuration:delay?autoDelay[delay]+"ms":undefined}} onClick={stop}>
    <span>{action}</span>Взять управление
  </button>;
}

export function ActionBar({auto,takeOver}:{auto:boolean;takeOver:()=>void}) {
  const {t,en,playerName}=useText();
  const [game,heroId,startHand,room,kind,skipFoldedHand,practice,manualPause,togglePause,botDelayMs,nextBot,advice,coachOn,mode]=useGame(useShallow(state=>[
    state.game,state.heroId,state.startHand,state.room,state.kind,
    state.skipFoldedHand,state.practice,state.manualPause,state.togglePause,state.botDelayMs,
    state.nextBot,state.advice,state.coachOn,state.mode,
  ] as const));
  if(!game) return null;
  if(manualPause) return <div className="actions"><button className="key gold next-hand" onClick={togglePause}>{t("Продолжить игру")}</button></div>;
  const acting = game.players[game.toAct];
  const actor=acting && playerName(acting,room);
  const hero=game.players.find(player=>player.id===heroId);
  const seated = !room || !!room.mySeatId;
  const mine=!game.handOver && acting?.id===heroId && seated;
  const hint=(room?coachOn:mode==="coach") && mine && advice?.step===game.history.length?advice.decision.choice:undefined;
  if(auto){
    const choice=advice?.menu.find(option=>option.id===hint);
    const action=game.handOver?t("Следующая раздача"):mine?choice?en?choice.label:actionTitle(choice.label):t("Считаю шансы…"):t("Ходит")+" "+actor;
    const delay=game.handOver && !room?"next":choice?"decision":undefined;
    return <div className="actions"><TakeOver key={game.handNumber+":"+game.history.length+":"+delay} delay={delay} action={t("Авто")+" · "+action} stop={takeOver}/></div>;
  }
  const step=kind==="solo" && !botDelayMs && !mine && !game.handOver;
  const automatic=hero && !hero.folded && !hero.allIn && !hero.sittingOut && !game.handOver && (mine || hero.needsToAct);
  return <div className={"actions"+(mine?" choosing":"")} data-hint={hint}>
    {step && <button className="key mint next-hand" onClick={nextBot}>{actor} ›</button>}
    {!auto && automatic && <Preselect key={[game.handNumber,game.street,game.currentBet,hero.committed,heroId].join(":")} mine={mine} check={game.currentBet===hero.committed}/>}
    {game.handOver ? <>
      {room ? <span>{t("Следующая раздача")} {room.nextHandAt && <Countdown deadline={room.nextHandAt}/>}</span>:
        practice.hands===SERIES_LENGTH?<div className="series-actions">
          <button className="key gold next-hand" onClick={startHand}>{t("Новая серия")}</button>
          <Link href="/league#friends">К друзьям ›</Link>
        </div>:<button className="key gold next-hand" onClick={startHand}>{t("Следующая раздача")}</button>}
    </> : kind==="solo" && game.players.find(player=>player.id===heroId)?.folded ?
      <button className="key next-hand" onClick={skipFoldedHand}>{t("Пропустить ходы ботов")}</button> : mine ?
      <Decision key={game.handNumber+":"+game.history.length} game={game}/> : step?null:
      <span className="waiting">{!seated && t("Наблюдение")+" · "}{seated && !hero?.folded && (room?coachOn:mode==="coach")
        ? (en?"Stack: ":"Стек: ")+(hero?.stack??0)+" · "+((hero?.stack??0)/game.bb).toLocaleString(en?"en":"ru")+" "+t("ББ")
        :t("Ходит")+" "+actor}</span>}
  </div>;
}

function Preselect({mine,check}:{mine:boolean;check:boolean}){
  const {t}=useText();
  const [armed,arm]=useState(false);
  const sent=useRef(false);
  const [humanAct,suspended]=useGame(useShallow(state=>[
    state.humanAct,state.suspended,
  ] as const));
  useEffect(()=>{
    const reset=()=>arm(false);
    document.addEventListener("visibilitychange",reset);
    return ()=>document.removeEventListener("visibilitychange",reset);
  },[]);
  useEffect(()=>{
    if(!mine || !armed || sent.current || suspended) return;
    sent.current=true;
    humanAct({type:check?"check":"fold"});
  },[mine,armed,check,humanAct,suspended]);
  if(mine || suspended) return null;
  return <button className="preselect" aria-pressed={armed} title="Отменится при изменении ставки" onClick={()=>arm(!armed)}>
    {armed?"✓ ":""}{check?t("Авточек"):t("Автопас")}
  </button>;
}

function Decision({game}:{game:GameState}) {
  const {foldLeft,fastFold}=useContext(TableOptions);
  const {t}=useText();
  const [humanAct,room,advice,mode,coachOn]=useGame(useShallow(state=>[
    state.humanAct,state.room,state.advice,state.mode,state.coachOn,
  ] as const));
  const legal=legalActions(game);
  const menu=actionMenu(game);
  const [raise,openRaise]=useState(false);
  const [confirm,ask]=useState(false);
  const [amount,change]=useState(legal.minRaiseTo);
  const {options}=useArcade();
  const [draft,edit]=useState<string>();
  const protectedUntil=useRef(0);
  const raiseButton=useRef<HTMLButtonElement>(null);
  const amountInput=useRef<HTMLInputElement>(null);
  const cancel=useRef<HTMLButtonElement>(null);
  const returning=useRef(false);
  useEffect(()=>{
    if(confirm) cancel.current?.focus();
    else if(raise) (amountInput.current?.disabled?cancel.current:amountInput.current)?.focus();
    else if(returning.current) raiseButton.current?.focus();
  },[raise,confirm]);
  function closeRaise(){
    edit(undefined);
    returning.current=true;
    openRaise(false);
  }
  function confirmAll(event:MouseEvent){
    protectedUntil.current=event.timeStamp+300;
    ask(true);
  }
  function beginRaise(event:MouseEvent){
    protectedUntil.current=event.timeStamp+300;
    const enabled=room?coachOn:mode==="coach";
    const suggested=enabled && advice?.step===game.history.length ?
      menu.find(option=>option.id===advice.decision.choice)?.action.amount : undefined;
    change(suggested && suggested<legal.maxRaiseTo?suggested:legal.minRaiseTo);
    openRaise(true);
  }
  const callAll=legal.canCall && legal.callAmount===game.players[game.toAct].stack;
  const call=()=>humanAct({type:"call"},"call");
  const afterCall=pot(game)+legal.callAmount;
  const presets=[legal.minRaiseTo,game.currentBet+Math.round(afterCall/2),game.currentBet+afterCall,legal.maxRaiseTo];
  const labels=["Мин","½ банка","Банк","Макс"];
  const valid=draft===undefined || (/^\d+$/.test(draft) && Number(draft)>=legal.minRaiseTo && Number(draft)<=legal.maxRaiseTo);
  function choose(value:number){
    edit(undefined);
    if(value!==amount && presets.includes(value) && options.haptics) impact(false);
    change(value);
  }
  const allIn=amount===legal.maxRaiseTo;
  function submit(event:MouseEvent){
    if(!valid || event.timeStamp<protectedUntil.current) return;
    if(allIn) confirmAll(event);
    else humanAct({type:legal.isBet?"bet":"raise",amount});
  }
  if(confirm) return <>
    <button ref={cancel} className="key" onClick={()=>ask(false)}>{t("Назад")}</button>
    <button className="key red commit-all" onClick={event=>{
      if(event.timeStamp<protectedUntil.current) return;
      if(callAll) call();
      else humanAct({type:"allin"},"all_in");
    }}>{t("Олл-ин")} · {game.players[game.toAct].stack}</button>
  </>;
  if(raise) return <>
    <div className="wager" role="group" aria-label="Размер ставки" onKeyDown={event=>{if(event.key==="Escape") closeRaise()}}>
      <div className="presets">
        {presets.map((value,index)=><button key={index} disabled={value<legal.minRaiseTo || value>legal.maxRaiseTo} aria-pressed={valid && amount===value} onClick={()=>choose(value)}>
          {labels[index]}
        </button>)}
        <input type="text" inputMode="numeric" aria-label="Точная ставка" aria-invalid={!valid} value={draft??String(amount)}
          onFocus={event=>event.target.select()} onChange={event=>{
            const value=event.target.value;
            edit(value);
            if(/^\d+$/.test(value) && Number(value)>=legal.minRaiseTo && Number(value)<=legal.maxRaiseTo) change(Number(value));
          }} onBlur={()=>{if(valid) edit(undefined)}}/>
      </div>
      <button ref={cancel} className="square cancel" aria-label="Отменить ставку" onClick={closeRaise}>×</button>
      <button className="square" aria-label="Уменьшить" disabled={amount<=legal.minRaiseTo} onClick={()=>choose(amount-1)}>−</button>
      <input ref={amountInput} type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} value={amount} aria-label="Сумма"
        disabled={legal.minRaiseTo===legal.maxRaiseTo}
        style={{backgroundSize:100*(amount-legal.minRaiseTo)/Math.max(1,legal.maxRaiseTo-legal.minRaiseTo)+"% 7px,100% 11px"}}
        onChange={event=>choose(Number(event.target.value))}/>
      <button className="square" aria-label="Увеличить" disabled={amount>=legal.maxRaiseTo} onClick={()=>choose(amount+1)}>+</button>
      <button className="key gold submit-bet" disabled={!valid} onClick={submit}>
        {!valid?legal.minRaiseTo+"…"+legal.maxRaiseTo:<>{allIn?t("Олл-ин"):legal.isBet?t("Ставка"):t("Рейз до")} <b><ChipStack amount={amount}/>{amount}</b></>}
      </button>
    </div>
  </>;
  const quick=fastFold && !room;
  const fold=<button className="key red" disabled={!legal.canFold} aria-label={quick?t("Быстрый сброс"):undefined}
    onClick={()=>quick?useGame.getState().fastFold(game):humanAct({type:"fold"},"fold")}>
    {t("Сброс")}{quick && <span aria-hidden>»</span>}
  </button>;
  const increase=<button ref={raiseButton} className="key gold" disabled={!legal.canRaise} onClick={beginRaise}>{legal.isBet?t("Ставка"):t("Рейз")}</button>;
  return <>
    {foldLeft?fold:increase}
    {legal.canCheck ? <button className="key mint" onClick={()=>humanAct({type:"check"},"check")}>{t("Чек")}</button> :
      legal.canCall && <button className="key mint" onClick={callAll?confirmAll:call}>{t("Колл")} {legal.callAmount}</button>}
    {foldLeft?increase:fold}
  </>;
}
