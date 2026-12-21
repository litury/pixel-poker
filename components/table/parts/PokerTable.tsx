"use client";
import {useShallow} from "zustand/react/shallow";
import {useText} from "@/components/locale";
import {useEffect, useRef, useState, useSyncExternalStore} from "react";
import {describeMove,pocketName} from "./TableTools";
import { payout, pot, positionName } from "@/lib/game";
import {bestFive,collectAt,combinationOf,improvement,payoutTier} from "./feedback";
import {ChipStack} from "./ChipStack";
import {Counter} from "@/components/arcade/Counter";
import {rivals} from "@/lib/game/crew";
import { useGame,type Replay } from "@/store/game";
import { Crown, PlayingCard } from "@/components/cards";
import {TableSeats,Assistance,assistance} from "./TableSeats";
import {useTableMotion} from "./useTableMotion";
import {gamePlatform} from "@/lib/platform";
import { Disclosure,Popup, useArcade } from "@/components/arcade";
import {cue,foley,playVoice,stopVoice,setTension,accent} from "@/components/arcade/audio";
import {clip} from "@/components/arcade/audio/coach";
import {impact} from "@/components/platform";
import {SERIES_LENGTH,readProfile,trainingTip} from "@/lib/training";

export const streets = {preflop:"Префлоп",flop:"Флоп",turn:"Тёрн",river:"Ривер",showdown:"Вскрытие"};

function SkipNote({summary}:{summary:string}){
  const [visible,show]=useState(true);
  useEffect(()=>{
    const timer=setTimeout(()=>show(false),2100);
    return ()=>clearTimeout(timer);
  },[]);
  return visible?<span className="skip-note" role="status">{summary}</span>:null;
}

export function Results({replay}:{replay:Replay}) {
  if(!replay.results?.length) return null;
  const total=replay.results.reduce((sum,result)=>sum+result.amount,0);
  return <Disclosure label="Выплаты" icon="trophy" count={"Банк "+total}>
    {replay.results.map((result,index)=><section key={index}>
      {replay.results!.length>1 && <small>{index?"Доп. банк "+index:"Основной банк"} · {result.amount}</small>}
      {result.winners.map(id=>{
        const hole=replay.shown[id];
        const five=hole?bestFive([...hole,...replay.board]):[];
        return <div key={id}>
          <div className="decision-grade"><span>{replay.names[id]}</span><b className="profit">{payout(result,id)}</b></div>
          {!!five.length && <><small>{combinationOf(five).name}</small><div className="board winning-five">{five.map(card=><PlayingCard key={card} card={card}/>)}</div></>}
        </div>;
      })}
    </section>)}
  </Disclosure>;
}

const reducedMotion="(prefers-reduced-motion: reduce)";
function listenMotion(change:()=>void){
  const media=matchMedia(reducedMotion);
  media.addEventListener("change",change);
  return ()=>media.removeEventListener("change",change);
}


export function PokerTable({automatic=false}:{automatic?:boolean}) {
  const {t,en,playerName}=useText();
  const [coachOn,game,room,heroId,stats,seats,practice,reward,decisions,mode,clockSkew,skipped]=useGame(useShallow(state=>[
    state.coachOn,state.game,
    state.room,state.heroId,state.stats,state.seats,
    state.practice,state.reward,state.decisions,state.mode,state.clockSkew,
    state.skipped,
  ] as const));
  const [detail,inspect] = useState("");
  const hand = game?.handNumber;
  const over = game?.handOver;
  const teaching=room?coachOn:mode==="coach";
  const stage = game?.street;
  const event=game?.history.at(-1);
  const actionKey=hand+":"+game?.history.length;
  const lastPlayed=useRef("");
  const lastHand=useRef<number|undefined>(undefined);
  const lastBoard=useRef(0);
  const lastBest=useRef(practice.best);
  const {options}=useArcade();
  const reduce=useSyncExternalStore(listenMotion,()=>matchMedia(reducedMotion).matches,()=>true);
  const animate=options.motion && !reduce;
  const stageRef=useTableMotion(game,animate,lastBoard);
  const hero = game?.players.find(player=>player.id===heroId);
  const results=game?.results??[];
  const net=hero ? results.reduce((sum,result)=>sum+payout(result,hero.id),0)-hero.totalCommitted : 0;
  const split=results[0]?.winners.length>1;
  const shared=split && results[0].winners.includes(heroId);
  const victory=net>0 && !shared;
  const tier=payoutTier(net,game?.bb??2);
  const hole=hero && !hero.folded && hero.hole.every(card=>card>=0) ? hero.hole : [];
  const cards=game && hole.length ? [...hole,...game.board] : [];
  const combination=combinationOf(cards);
  const rare=victory && stage==="showdown" && combination.level>=6;
  const mainWinner = game?.players.find(player=>player.id===game.results?.[0]?.winners[0]);
  const outcome=hero?.folded && !split && mainWinner?playerName(mainWinner,room):
    t(hero?.folded?(split?"Делёж":"Пас"):shared?"Делёж":victory?"Победа":net<0?"Поражение":"Без потерь");
  const action=event?.type;
  const added=event?.added??0;
  const myTurn=!!game && !over && game.players[game.toAct]?.id===heroId;
  const boardSize=game?.board.length??0;
  const tension=!!game && !over && game.players.some(player=>player.allIn && !player.folded);
  const raised=action==="raise" || action==="bet" || action==="allin";
  const improved=game && !over && hole.length ? improvement(hole,game.board) : null;
  const marked=improved?.marked.join(",")??"";
  const level=improved?.level??0;
  useEffect(()=>{
    setTension(tension);
    return ()=>setTension(false);
  },[tension]);
  useEffect(()=>{
    if(!level || !animate || !stageRef.current) return;
    const values=marked.split(",");
    const color=level>=6?"#ffd465":level>=3?"#60ffdb":"#fff1a1";
    const matches=Array.from(stageRef.current.querySelectorAll<HTMLElement>(".board [data-card],.mine [data-card]"))
      .filter(card=>values.includes(card.dataset.card!));
    const pulses=matches.map((card,index)=>card.animate([
      {translate:"0 0"},
      {translate:"0 -9%",boxShadow:"0 0 0 2px "+color+",0 0 16px "+color,filter:"brightness(1.18)"},
      {translate:"0 0"}
    ],{delay:250+(level>=4?index*52:0),duration:level>=4?530:360,iterations:level===2?2:1}));
    return ()=>pulses.forEach(pulse=>pulse.cancel());
  },[hand,boardSize,marked,level,animate,stageRef]);
  const deadline=myTurn?room?.turnDeadline:null;
  const warned=useRef<number|null>(null);
  useEffect(()=>{
    if(!deadline || warned.current===deadline) return;
    const timer=setTimeout(()=>{
      if(deadline<=Date.now()+clockSkew || document.hidden) return;
      warned.current=deadline;
      cue("warning");
      if(options.haptics) impact(true);
    },Math.max(0,deadline-clockSkew-Date.now()-5000));
    return ()=>clearTimeout(timer);
  },[deadline,clockSkew,options.haptics]);
  useEffect(()=>{
    if(!action || !stageRef.current || lastPlayed.current===actionKey) return;
    lastPlayed.current=actionKey;
    if(event?.timedOut && event.playerId===heroId && !document.hidden) cue("timeout");
    if(lastHand.current!==hand){
      lastHand.current=hand;
      lastBoard.current=0;
      if(!over) foley("deal");
    }else if(action==="fold" || action==="check") foley(action);
    else if(added && !over) foley("chips",added);
    if(action==="allin" && !over) cue("allIn");
    else if(raised && added>=20 && !over) cue("raise");
    if(boardSize>lastBoard.current){
      foley("flip",boardSize-lastBoard.current);
      if(level) accent(level);
      else if(boardSize===5 && !over) cue("river",.12);
    }
    lastBoard.current=boardSize;
    if(myTurn) cue("turn",.08);
    if(options.haptics && !document.hidden && (myTurn || (over && victory) || action==="allin")) impact(!!over || action==="allin");
    if(!over) return;
    if(!hero?.folded && hero){
      cue(rare || tier===3?"rare":victory?(tier===2?"big":"win"):shared || net===0?"split":"loss");
    }
    if(game && results.length) foley("collect",pot(game),collectAt/1000);
    if(!room){
      if(practice.hands===SERIES_LENGTH && practice.best!==lastBest.current) cue("record",.74);
      else if(practice.hands===SERIES_LENGTH && !decisions.some(move=>move.automatic)) cue("series",.74);
      else if(reward) cue("reward",.74);
      lastBest.current=practice.best;
    }
  },[actionKey,action,added,boardSize,hand,myTurn,options.haptics,over,victory,rare,net,shared,hero,practice,room,reward,game,level,raised,results.length,decisions,stageRef,event,heroId,tier]);
  useEffect(()=>{
    if(!over || room || mode!=="coach" || options.mix.mode==="off" || !options.sound || !decisions.length) return;
    const focus=trainingTip(readProfile().reviews);
    const street=focus?.street;
    const last=decisions.at(-1);
    const topic=focus && decisions.some(entry=>entry.street===street) &&
      (street==="preflop" || street==="flop" || street==="turn" || street==="river")?street:
      net<0 && !hero?.folded && last?.grade==="Best"?"good":null;
    if(!topic) return;
    const timer=setTimeout(()=>void playVoice(clip(topic)),1150);
    return ()=>{clearTimeout(timer);stopVoice()};
  },[over,room,mode,options.mix.mode,options.sound,decisions,net,hero?.folded,en]);
  const highlighted = game && stage==="showdown" && mainWinner && mainWinner.hole.every(card=>card>=0)
    ? bestFive([...mainWinner.hole,...game.board]) : [];
  const opponent = game?.players.find(player=>player.id===detail);
  function control(id:string,human:boolean){
    if(!human) return "bot";
    const seat=room?.seats.find(entry=>entry?.seatId===id);
    if(seat?.auto || (!room && id===heroId && automatic)) return "auto";
    if(seat?.coached || (!room && id===heroId && teaching)) return "coach";
    return null;
  }
  const detailMode=opponent && control(opponent.id,opponent.isHuman);
  const detailSeat=room?.seats.find(seat=>seat?.seatId===detail);
  const style=room?detailSeat?.personality:seats.find(seat=>seat.id===detail)?.personality;
  const telegramUsername=detailSeat?.profile?.telegramUsername;
  const winningHand=highlighted.length ? combinationOf(highlighted).name : stage==="showdown"?"Вскрытие":"Без вскрытия";
  return <section ref={stageRef} data-level={level || undefined} className={"stage"+(highlighted.length?" revealed":"")+(!over && raised && added>=20?" big-raise":"")+(tension?" tension":"")} aria-label="Стол">
    <div className="rail"><div className="cloth"/></div>
    {!over && raised && <div key={actionKey} aria-hidden className="felt-wave"/>}
    <div className="community">
      {game ? <>
        {over && hero ? <div key={"result"+hand} role="status" aria-label={outcome+", изменение вашего стека "+net} className={"bank outcome "+(victory?"won":shared?"split":hero.folded || net===0?"neutral":"lost")+(rare || tier===3?" premium":tier===2?" major":"")}>
          {(victory || hero.folded) && <Crown/>}<span className="result-label">{outcome}</span>
          {!hero.folded && net!==0 && <><b aria-hidden style={{minWidth:(String(Math.abs(net)).length+1)+"ch"}}>{net>0?"+":"−"}<Counter key={String(animate)} amount={Math.abs(net)} paid={animate && net>0?net:0} delay={220}/></b><span className="chip"/></>}
        </div> : <div className="bank"><ChipStack amount={pot(game)}/>{t("Банк")} <b><Counter key={hand+":"+pot(game)+":"+animate} amount={pot(game)} paid={animate?added:0} delay={0}/></b>
          <span className="in-pot"><span>{en?"In":"В игре"}</span> {game.players.filter(player=>!player.folded && !player.sittingOut).length}</span>
          {animate && added>0 && action!=="sb" && action!=="bb" && <i key={actionKey} className="pixel-fx fx-impact" aria-hidden/>}
        </div>}
        <div className="board">{Array.from({length:5},(_,index)=>{
          const card = game.board[index];
          return card===undefined ? <span className="card-slot" key={index}/> :
            <PlayingCard key={hand+"-"+index} card={card} delay={index<3 || over?index*55:0} highlight={highlighted.includes(card)}/>;
        })}</div>
        {!room && skipped && skipped.hand===hand && !over && stage==="preflop" && <SkipNote key={hand} summary={skipped.summary}/>}
        <div key={hand+":"+stage+":"+over} className="street">{over ? t(winningHand) :
          <>{stage && t(streets[stage])}{combination.name && !hero?.folded ? <> · <strong>{t(combination.name)}</strong></>:teaching && !hero?.folded && stage==="preflop" && hole.length===2 && <> · {pocketName(hole,t)}</>}</>}</div>
      </> : <div className="text-center">{room?"Стол "+room.code:"Подключение…"}<br/><small>{room?.mySeatId?"Вы за столом":room?"Введите имя":""}</small></div>}
    </div>
    <TableSeats animate={animate} highlighted={highlighted} net={net} inspect={inspect} control={control}/>
    {animate && over && victory && <i key={"prize"+hand} className={"pixel-fx "+(rare || tier===3?"fx-royal":tier===2?"fx-payout major-payout":"fx-payout")} aria-hidden/>}
    {opponent && <Popup menu title={playerName(opponent,room)} close={()=>inspect("")}>
      {gamePlatform()!=="yandex" && telegramUsername && detail!==heroId && <a className="small-link" href={"https://t.me/"+telegramUsername} target="_blank" rel="noopener noreferrer">
        {en?"Open Telegram":"Открыть Telegram"} ↗
      </a>}
      <strong className="control-info">{detailMode?<><Assistance mode={detailMode}/>{assistance[detailMode]}</>:"Играет самостоятельно"}</strong>
      <p className="note">{style?"Pixel Poker Crew":opponent.isHuman?"Игрок":"Бот"} · {game && positionName(game,game.players.indexOf(opponent))}</p>
      {style && <p className="note">{en?rivals[style].hintEn:rivals[style].hint}</p>}
      <div className="rank-strip">
        <div>Стек<strong>{opponent.stack}</strong></div>
        <div>В банке<strong>{opponent.totalCommitted}</strong></div>
        <div>Раздачи<strong>{stats[detail]?.hands??0}</strong></div>
      </div>
      <Disclosure label="Ходы" icon="history" initial>
        {!game?.history.some(event=>event.playerId===detail) && <p>Ходов пока нет</p>}
        {game?.history.filter(event=>event.playerId===detail).map((event,index)=><div className="decision-grade" key={index}><small>{streets[event.street]}</small><span>{describeMove(event)}</span></div>)}
      </Disclosure>
    </Popup>}
  </section>;
}
