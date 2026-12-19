"use client";
import {useText} from "@/components/locale";
import {useEffect,useRef,useState,type MouseEvent} from "react";
import {legalActions,type GameState} from "@/lib/game";
import {actionMenu} from "@/lib/poker/spot";
import {useGame} from "@/store/game";
import {SERIES_LENGTH} from "@/lib/training";
import {ChipStack} from "./ChipStack";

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

export function ActionBar({auto,takeOver}:{auto:boolean;takeOver:()=>void}) {
  const {t}=useText();
  const {game,heroId,startHand,room,kind,skipFoldedHand,practice,manualPause,togglePause,botDelayMs,nextBot,advice,coachOn,mode}=useGame();
  if(!game) return null;
  if(manualPause) return <div className="actions"><button className="key gold next-hand" onClick={togglePause}>{t("Продолжить игру")}</button></div>;
  const acting = game.players[game.toAct];
  const hero=game.players.find(player=>player.id===heroId);
  const seated = !room || !!room.mySeatId;
  const mine=!game.handOver && acting?.id===heroId && seated;
  const hint=(room?coachOn:mode==="coach") && mine && advice?.step===game.history.length?advice.decision.choice:undefined;
  const step=kind==="solo" && !botDelayMs && !mine && !game.handOver;
  const automatic=hero && !hero.folded && !hero.allIn && !hero.sittingOut && !game.handOver && (mine || hero.needsToAct);
  return <div className={"actions"+(mine?" choosing":"")} data-hint={hint} onClickCapture={event=>{if(auto && (event.target as Element).closest("button")) takeOver();}}>
    {step && <button className="key mint next-hand" onClick={nextBot}>{acting?.name} ›</button>}
    {!auto && automatic && <Preselect key={[game.handNumber,game.street,game.currentBet,hero.committed,heroId].join(":")} mine={mine} check={game.currentBet===hero.committed}/>}
    {game.handOver ? <>
      {room ? <span>{t("Следующая раздача")} {room.nextHandAt && <Countdown deadline={room.nextHandAt}/>}</span>:
        <button className="key gold next-hand" onClick={startHand}>{practice.hands===SERIES_LENGTH?t("Новая серия"):t("Следующая раздача")}</button>}
    </> : kind==="solo" && game.players.find(player=>player.id===heroId)?.folded ?
      <button className="key next-hand" onClick={skipFoldedHand}>{t("Пропустить ходы ботов")}</button> : mine ?
      <Decision key={game.handNumber+":"+game.history.length} game={game}/> : step?null:
      <span className="waiting">{seated?t("Ходит")+" ":"Наблюдение · Ходит "}{acting?.name}</span>}
  </div>;
}

function Preselect({mine,check}:{mine:boolean;check:boolean}){
  const {t}=useText();
  const [armed,arm]=useState(false);
  const sent=useRef(false);
  const {humanAct,suspended}=useGame();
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
  const {t}=useText();
  const {humanAct,room,advice,mode,coachOn}=useGame();
  const legal=legalActions(game);
  const menu=actionMenu(game);
  const [raise,openRaise]=useState(false);
  const [confirm,ask]=useState(false);
  const [amount,change]=useState(legal.minRaiseTo);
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
  const presets=[...new Set([legal.minRaiseTo,...menu.flatMap(option=>option.action.amount??[]),legal.maxRaiseTo])];
  const allIn=amount===legal.maxRaiseTo;
  function submit(event:MouseEvent){
    if(event.timeStamp<protectedUntil.current) return;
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
        {presets.map(value=><button key={value} aria-pressed={amount===value} onClick={()=>change(value)}>
          {value===legal.maxRaiseTo?t("Макс"):value}
        </button>)}
      </div>
      <button ref={cancel} className="square cancel" aria-label="Отменить ставку" onClick={closeRaise}>×</button>
      <button className="square" aria-label="Уменьшить" disabled={amount<=legal.minRaiseTo} onClick={()=>change(amount-1)}>−</button>
      <input ref={amountInput} type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} value={amount} aria-label="Сумма"
        disabled={legal.minRaiseTo===legal.maxRaiseTo}
        style={{backgroundSize:100*(amount-legal.minRaiseTo)/Math.max(1,legal.maxRaiseTo-legal.minRaiseTo)+"% 7px,100% 11px"}}
        onChange={event=>change(Number(event.target.value))}/>
      <button className="square" aria-label="Увеличить" disabled={amount>=legal.maxRaiseTo} onClick={()=>change(amount+1)}>+</button>
      <button className="key gold submit-bet" onClick={submit}>
        {allIn?t("Олл-ин"):legal.isBet?t("Ставка"):t("Рейз до")} <b><ChipStack amount={amount}/>{amount}</b>
      </button>
    </div>
  </>;
  return <>
    <button className="key red" disabled={!legal.canFold} onClick={()=>humanAct({type:"fold"},"fold")}>{t("Сброс")}</button>
    {legal.canCheck ? <button className="key mint" onClick={()=>humanAct({type:"check"},"check")}>{t("Чек")}</button> :
      legal.canCall && <button className="key mint" onClick={callAll?confirmAll:call}>{t("Колл")} {legal.callAmount}</button>}
    <button ref={raiseButton} className="key gold" disabled={!legal.canRaise} onClick={beginRaise}>{legal.isBet?t("Ставка"):t("Рейз")}</button>
  </>;
}
