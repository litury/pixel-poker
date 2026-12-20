"use client";
import {useShallow} from "zustand/react/shallow";
import {useText} from "@/components/locale";
import {useContext,useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from "react";
import {describeMove,pocketName,TableOptions,TurnMeter} from "./TableTools";
import { payout, pot, positionName } from "@/lib/game";
import {bestFive,cashAt,collectAt,combinationOf,improvement} from "./feedback";
import {ChipStack} from "./ChipStack";
import {Counter} from "@/components/arcade/Counter";
import {rivals} from "@/lib/game/crew";
import { useGame,type Replay } from "@/store/game";
import { Crown, PlayingCard } from "@/components/cards";
import {SeatAvatar} from "./SeatAvatar";
import {gamePlatform} from "@/lib/platform";
import { Disclosure,Popup, useArcade } from "@/components/arcade";
import {cue,foley,playVoice,stopVoice,setTension,accent} from "@/components/arcade/audio";
import {clip} from "@/components/arcade/audio/coach";
import {impact} from "@/components/platform";
import {SERIES_LENGTH,readProfile,trainingTip} from "@/lib/training";

export const streets = {preflop:"Префлоп",flop:"Флоп",turn:"Тёрн",river:"Ривер",showdown:"Вскрытие"};
const verbs = {sb:"МБ",bb:"ББ",fold:"Сброс",raise:"Рейз",bet:"Ставка",check:"Чек",call:"Колл",allin:"Олл-ин"};

function FoldedPocket({cards,online,net}:{cards:number[];online:boolean;net:number}){
  const [hidden,setHidden]=useState(online);
  const action=hidden?"Показать сброшенные карты":"Скрыть сброшенные карты";
  return <button type="button" className="pocket" title={action} onClick={()=>setHidden(value=>!value)}>
    <span className="fold-action">{action}</span>
    {cards.map(card=><span key={card} className={"fold-card"+(hidden?" concealed":"")}>
      <span aria-hidden={hidden}><PlayingCard card={card}/></span>
      <span aria-hidden="true"><PlayingCard/></span>
    </span>)}
    <span className="pass-stamp">Пас{net<0?" −"+Math.abs(net):""}</span>
  </button>;
}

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

const assistance={bot:"Компьютерный соперник",auto:"Автопилот принимает решения",coach:"Тренер подсказывает, игрок решает сам"};

function Assistance({mode}:{mode:keyof typeof assistance}){
  return <svg className={"ai-mark ai-"+mode} role="img" aria-label={assistance[mode]} viewBox="0 0 16 16">
    <title>{assistance[mode]}</title>
    <path fill="#14132d" d="M5 0h6v4h4v3h1v6h-2v3H2v-3H0V7h1V4h4z"/>
    <path fill="currentColor" d="M7 1h2v4h5v8H2V5h5zM4 13h8v2H4z"/>
    <path fill="#14132d" d={mode==="auto"?"M6 6h2v1h2v1h2v2h-2v1H8v1H6z":mode==="bot"?"M4 7h3v3H4zm5 0h3v3H9z":"M4 7h8v2H9v2H7V9H4z"}/>
  </svg>;
}

export function PokerTable({automatic=false}:{automatic?:boolean}) {
  const {t,en,playerName}=useText();
  const {timer,blinds}=useContext(TableOptions);
  const [manualPause,suspended,coachOn,game,room,heroId,stats,seats,avatar,practice,reward,decisions,mode,clockSkew,skipped]=useGame(useShallow(state=>[
    state.manualPause,state.suspended,state.coachOn,state.game,
    state.room,state.heroId,state.stats,state.seats,state.avatar,
    state.practice,state.reward,state.decisions,state.mode,state.clockSkew,
    state.skipped,
  ] as const));
  const [detail,inspect] = useState("");
  const hand = game?.handNumber;
  const over = game?.handOver;
  const teaching=room?coachOn:mode==="coach";
  const stage = game?.street;
  const stageRef=useRef<HTMLElement>(null);
  const event=game?.history.at(-1);
  const actionKey=hand+":"+game?.history.length;
  const lastPlayed=useRef("");
  const lastHand=useRef<number|undefined>(undefined);
  const lastBoard=useRef(0);
  const previousDeal=useRef<number|undefined>(undefined);
  const dealerSeat=useRef<HTMLElement|null>(null);
  const lastBest=useRef(practice.best);
  const {options}=useArcade();
  const reduce=useSyncExternalStore(listenMotion,()=>matchMedia(reducedMotion).matches,()=>true);
  const animate=options.motion && !reduce;
  const hero = game?.players.find(player=>player.id===heroId);
  const results=game?.results??[];
  const winners=results.flatMap((result,index)=>index && result.eligible.length===1 ? [] : result.winners);
  const net=hero ? results.reduce((sum,result)=>sum+payout(result,hero.id),0)-hero.totalCommitted : 0;
  const split=results[0]?.winners.length>1;
  const shared=split && results[0].winners.includes(heroId);
  const victory=net>0 && !shared;
  const hole=hero && !hero.folded && hero.hole.every(card=>card>=0) ? hero.hole : [];
  const cards=game && hole.length ? [...hole,...game.board] : [];
  const combination=combinationOf(cards);
  const rare=victory && stage==="showdown" && combination.level>=6;
  const mainWinner = game?.players.find(player=>player.id===game.results?.[0]?.winners[0]);
  const outcome=hero?.folded && !split && mainWinner?playerName(mainWinner,room):
    t(hero?.folded?(split?"Делёж":"Пас"):shared?"Делёж":victory?"Победа":net<0?"Поражение":"Без потерь");
  const actorId=event?.playerId;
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
  useLayoutEffect(()=>{
    const stageNode=stageRef.current;
    const dealer=stageNode?.querySelector<HTMLElement>(".dealer");
    const former=dealerSeat.current;
    dealerSeat.current=dealer?.parentElement??null;
    if(!animate || !dealer || !former?.isConnected || former===dealer.parentElement) return;
    const start=former.getBoundingClientRect();
    const end=dealer.getBoundingClientRect();
    const flight=dealer.animate([
      {translate:(start.right-end.right+end.width*.4-2)+"px "+(start.top-end.top-end.height*.66+2)+"px",rotate:"-270deg"},
      {translate:"0 0",rotate:"0deg"}
    ],{duration:380,easing:"cubic-bezier(.22,.7,.25,1)"});
    return ()=>flight.cancel();
  },[animate,hand,game?.button]);
  useLayoutEffect(()=>{
    const stageNode=stageRef.current;
    const previous=previousDeal.current;
    previousDeal.current=hand;
    if(!stageNode || !animate || !hand) return;
    const origin=stageNode.getBoundingClientRect();
    const sweep=previous!==undefined && previous!==hand;
    const backs:HTMLElement[]=[];
    if(sweep){
      for(let index=0;index<lastBoard.current;index++){
        const back=document.createElement("span");
        back.className="back-card swept-card";
        back.style.left=50+(index-2)*9+"%";
        stageNode.appendChild(back);
        backs.push(back);
        const slide=back.animate([{opacity:.7},{translate:(2-index)*85+"% -50%",scale:.45,rotate:"13deg",opacity:0}],{duration:145,easing:"ease-in"});
        slide.onfinish=()=>back.remove();
      }
    }
    const flights=Array.from(stageNode.querySelectorAll<HTMLElement>(".seat:not(.folded) .pocket .pc")).map((card,index)=>{
      const target=card.getBoundingClientRect();
      const left=origin.left+origin.width*.5-target.left-target.width/2;
      const top=origin.top+origin.height*.43-target.top-target.height/2;
      return card.animate([
        {translate:left+"px "+top+"px",scale:.48,opacity:0},
        {opacity:1,offset:.35},
        {translate:"0px 0px",scale:1,opacity:1}
      ],{delay:(sweep?85:0)+(index%2*6+Math.floor(index/2))*25,duration:210,easing:"ease-out",fill:"backwards"});
    });
    return ()=>{
      flights.forEach(flight=>flight.cancel());
      backs.forEach(back=>back.remove());
    };
  },[animate,hand]);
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
  },[hand,boardSize,marked,level,animate]);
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
      cue(rare?"rare":victory?(net>=50?"big":"win"):shared || net===0?"split":"loss");
    }
    if(game && results.length) foley("collect",pot(game),collectAt/1000);
    if(!room){
      if(practice.hands===SERIES_LENGTH && practice.best!==lastBest.current) cue("record",.74);
      else if(practice.hands===SERIES_LENGTH && !decisions.some(move=>move.automatic)) cue("series",.74);
      else if(reward) cue("reward",.74);
      lastBest.current=practice.best;
    }
  },[actionKey,action,added,boardSize,hand,myTurn,options.haptics,over,victory,rare,net,shared,hero,practice,room,reward,game,level,raised,results.length,decisions]);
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
  useEffect(()=>{
    if(!animate || !stageRef.current || (!added && !over)) return;
    const stageNode=stageRef.current;
    const bank=stageNode.querySelector<HTMLElement>(".bank");
    if(!bank) return;
    const flights:Animation[]=[];
    const chips:HTMLElement[]=[];
    const boundary=stageNode.getBoundingClientRect();
    const target=bank.getBoundingClientRect();
    const centerX=target.left+target.width/2;
    const centerY=target.top+target.height/2;
    for(const seat of stageNode.querySelectorAll<HTMLElement>("[data-player]")){
      const amount=over?Number(seat.dataset.paid):seat.dataset.player===actorId?added:0;
      if(!amount) continue;
      const source=seat.getBoundingClientRect();
      const offsetX=source.left+source.width/2-centerX;
      const offsetY=source.top+source.height/2-centerY;
      const side=offsetX<0?-1:1;
      const launch=over?side*Math.min(boundary.width*.36,bank.offsetWidth/2+22):0;
      const major=over && amount>=50;
      const total=major?10:Math.min(over?7:5,1+Math.floor(Math.log2(amount)));
      for(let index=0;index<total;index++){
        const chip=document.createElement("span");
        chip.className="chip flying";
        chip.style.left=centerX-boundary.left-11+"px";
        chip.style.top=centerY-boundary.top-11+"px";
        stageNode.appendChild(chip);
        chips.push(chip);
        const trail=chip.animate([
          {transform:"translate("+offsetX+"px,"+offsetY+"px) scale(.7)",opacity:0},
          {transform:"translate("+((over && Math.abs(offsetX)<15?launch:offsetX*.54)+Math.sin(index*2)*(major?24:9))+"px,"+(offsetY*.54-25-index*3)+"px) rotate(120deg) scale(1.1)",opacity:1},
          {transform:"translate("+launch+"px,0) rotate(240deg)",opacity:.95}
        ],{duration:over?cashAt-collectAt:225,delay:over?collectAt+index*26:index*17,direction:over?"reverse":"normal",easing:"ease-in-out"});
        flights.push(trail);
        trail.onfinish=()=>chip.remove();
      }
    }
    if(!over) flights.push(bank.animate([{scale:1},{scale:1.08},{scale:1}],{delay:200,duration:155}));
    return ()=>{
      flights.forEach(flight=>flight.cancel());
      chips.forEach(chip=>chip.remove());
    };
  },[actionKey,actorId,added,animate,over,net,rare,victory]);
  const rotated = Math.max(0,room?.seats.findIndex(seat=>seat?.seatId===heroId)??0);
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
        {over && hero ? <div key={"result"+hand} role="status" aria-label={outcome+", изменение вашего стека "+net} className={"bank outcome "+(victory?"won":shared?"split":hero.folded || net===0?"neutral":"lost")+(rare?" premium":net>=50?" major":"")}>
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
    {Array.from({length:6},(_,place)=>{
      const slot = (place+rotated)%6;
      const seat = room?.seats[slot];
      const index = room ? game?.players.findIndex(player=>player.id===seat?.seatId)??-1 : slot;
      const player = game?.players[index];
      const personality=room?seat?.personality:seats[index]?.personality;
      const portrait=personality?rivals[personality].portrait:room?seat?.profile?.avatar??slot:avatar;
      const face=<SeatAvatar key={seat?.seatId??"avatar-"+hand} slot={portrait} crew={!!personality} profile={seat?.profile}/>;
      const mine = player?.id===heroId;
      const mode=player && control(player.id,player.isHuman);
      const active = player && !over && game?.toAct===index;
      const visible = mine || (stage==="showdown" && !player?.folded);
      const winner = player && winners.includes(player.id);
      const paid = player && results.reduce((sum,result)=>sum+payout(result,player.id),0);
      const last = player && game?.history.filter(event=>event.playerId===player.id && event.street===stage).at(-1);
      const label = player?.folded?"Сброс":player?.allIn?"Олл-ин":last ? verbs[last.type] : "";
      return <div key={place} className={["seat","seat"+place,active?"turn":"",mine?"mine":"",winner?"winner":"",player?.folded?"folded":"",player?.allIn && !over?"committed-all":""].join(" ")}>
        {player && game ? <>
          {mine && player.folded ? <FoldedPocket key={"fold-"+hand} cards={player.hole} online={!!room} net={net}/> :
          <div key={"pocket-"+hand} className="pocket">{player.hole.map((card,order)=>
            <PlayingCard key={hand+"-"+order+"-"+visible} card={visible?card:undefined} delay={!mine && visible && over?place*40+order*35:0} highlight={visible && highlighted.includes(card)}/>)}
          </div>}
          {animate && player.id===actorId && action==="check" && !over && <i key={actionKey} className="knock" aria-hidden/>}
          <button className="seat-tag" data-player={player.id} data-paid={paid} onClick={()=>inspect(player.id)}>
            {animate && player.id===actorId && action==="allin" && <i key={actionKey} className="pixel-fx fx-sparks" aria-hidden/>}
            {over && room?.reactions?.[player.id]!==undefined ?
              <span className="table-emote" key={"reaction"+hand} data-face={room.reactions[player.id]}>{["Класс!","Ого!","GG"][room.reactions[player.id]]}</span>:
              animate && over && winner && <i key={"smile"+hand} className="pixel-fx fx-reaction" aria-hidden/>}
            {active && (room?.turnDeadline || (!room && timer && mine)) && <TurnMeter key={actionKey} deadline={room?.turnDeadline} paused={!room && (manualPause || suspended)}/>}
            {face}
            <span className="identity"><span className="player-name">{mine?t("Вы"):playerName(player,room)}</span>
            <span className="stack" aria-label={"Фишки: "+player.stack}><span className="chip"/>{blinds?(player.stack/game.bb).toLocaleString("ru-RU",{maximumFractionDigits:1})+" ББ":<Counter key={hand+":"+paid+":"+animate} amount={player.stack} paid={animate?paid??0:0} delay={cashAt}/>}</span></span>
            {game.button===index && <small className="dealer" title="Дилер" aria-label="Дилер"/>}
            {mode && !seat?.away && seat?.connected!==false && <Assistance mode={mode}/>}
            <span className="role">{seat?.away?"ПАУЗА":seat && !seat.connected && !seat.isBot?"ОФЛАЙН":""}</span>
          </button>
          <span key={"move-"+label+":"+player.committed} className="move">
            {winner?<><Crown/> {split?t("Доля"):t("Банк")} {paid}</>:over?null:active?mine?t("Ваш ход"):t("Ход"):player.folded?null:last?.type==="sb" || last?.type==="bb"?<span className="blind" title={last.type==="sb"?"Малый блайнд":"Большой блайнд"}>{t(label)}</span>:t(label)}
            {!over && !player.folded && player.committed>0 && <span className="stake" aria-label={"На столе "+player.committed}><ChipStack amount={player.committed}/>{player.committed}</span>}
          </span>
        </> : seat ? <div className="seat-tag">{face}<span className="identity"><span className="player-name">{seat.profile?.displayName??playerName({name:seat.name,isHuman:!seat.isBot})}</span><small>{seat.isBot?(en?"Bot":"Бот"):seat.away?t("Пауза"):(en?"Seated":"За столом")}</small></span></div>
        : room && !game && !room.mySeatId && <span className="seat-number">№ {slot+1}</span>}
      </div>;
    })}
    {animate && over && victory && <i key={"prize"+hand} className={"pixel-fx "+(rare?"fx-royal":net>=50?"fx-payout major-payout":"fx-payout")} aria-hidden/>}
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
