"use client";
import { useState,useEffect,useRef,type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useGame,type DecisionRecord } from "@/store/game";
import { ActionBar,actionTitle,Countdown } from "./parts/ActionBar";
import { PokerTable } from "./parts/PokerTable";
import { Controls,Disclosure,Popup,Icon,useArcade,LivePanel } from "@/components/arcade";
import {ConnectionIssue} from "@/components/roomSocket";
import { SERIES_LENGTH,readProfile,trainingTip } from "@/lib/training";
import { rivals } from "@/lib/game/bots";
import { track } from "@/lib/analytics";
import {clip,topicFor} from "@/components/arcade/audio/coach";
import {useText} from "@/components/locale";
import {MoveFeed,TableOptions,TableSettings,useTableOptions} from "./parts/TableTools";
import {positions} from "@/lib/coach/preflop";
import {playVoice,stopVoice,watchVoice,whenAudioReady} from "@/components/arcade/audio";

const Analysis = dynamic(()=>import("./parts/Analysis"));

const percent=(value:number)=>Math.round(value*100)+"%";

function explain(choice:DecisionRecord["coachChoice"],equity:number,threshold:number|null){
  if(choice==="check") return "Можно продолжить бесплатно.";
  if(choice==="fold") return threshold!=null && equity<threshold?"Колл слишком дорог.":"Лучше сохранить фишки.";
  if(choice==="call") return threshold!=null && equity>=threshold?"Шансов хватает для колла.":"Уравнять без повышения.";
  if(choice==="all_in") return "Давим на соперника всем стеком.";
  return equity>=.5?"Сильная рука — увеличим банк.":"Ставка может выбить соперников.";
}

function CoachRadio(){
  const radio=useRef<HTMLSpanElement>(null);
  useEffect(()=>watchVoice(level=>{
    if(radio.current) radio.current.dataset.voice=String(level);
  }),[]);
  return <span ref={radio} className="radio" aria-hidden/>;
}

function CoachLine({text,animate}:{text:string;animate:boolean}){
  if(!animate) return <span>{text}</span>;
  const characters=Array.from(text);
  const pace=Math.min(17,580/characters.length);
  return <span className="coach-line">
    <span className="sr-only">{text}</span>
    <span aria-hidden>{characters.map((letter,index)=>
      <span key={index} style={{animationDelay:index*pace+"ms"}}>{letter}</span>
    )}</span>
  </span>;
}

function Coach() {
  const {en,t}=useText();
  const {game,mode,advice,coachOn,setMode,heroId,setCoach,room,decisions,seats}=useGame();
  const {options,adjust,toggle}=useArcade();
  const speaking=options.sound && !!options.mix.speech && options.mix.mode!=="off";
  const [detail,setDetail]=useState(false);
  const enabled=room?coachOn:mode==="coach";
  const mine=game && !game.handOver && game.players[game.toAct]?.id===heroId;
  const current=mine && enabled && advice?.step===game.history.length ? advice : null;
  const best=current?.menu.find(option=>option.id===current.decision.choice);
  const text=best ? en?best.label:actionTitle(best.label) : "";
  const threshold=current?.facts.potOdds;
  const previous=enabled && game?.handOver?decisions.at(-1):undefined;
  const equity=current?.equity;
  const folded=game?.players.find(player=>player.id===heroId)?.folded;
  const actor=game?.players[game.toAct]?.name;
  const grades={Best:"Точный ход",Good:"Хороший ход",Questionable:"Спорный ход",Mistake:"Возможная ошибка"};
  const goodFold=folded && decisions.at(-1)?.grade==="Best";
  const title=!enabled?"Тренер":current?text:mine?"Считаю шансы…":goodFold?"Верный пас":previous?grades[previous.grade]:game?.handOver?"Раздача завершена":folded?"Вы сбросили":"Ходит "+actor;
  const aggressor=current && game?.history.findLast(entry=>entry.street===game.street && entry.playerId!==heroId && ["raise","bet","allin"].includes(entry.type));
  const rival=!room && aggressor && game?.players.find(player=>player.id===aggressor.playerId);
  const personality=rival && !rival.folded && seats.find(seat=>seat.id===rival.id)?.personality;
  const focus=enabled && !room && game?.handOver ? trainingTip(readProfile().reviews) : null;
  const tip=!en && focus && decisions.some(entry=>entry.street===focus.street) ? focus : null;
  const englishComment=current ? threshold!=null && threshold>0?"Break-even equity: "+percent(threshold):
    best?.id==="check"?"See the next card at no cost.":"Consider your position and stack.":
    previous?"Your play: "+previous.chosenLabel+" · Coach: "+previous.coachLabel:mine?"Comparing actions…":"Waiting for the next decision.";
  const comment=en?englishComment:tip?tip.text:current ? current.strategy?.reason??explain(current.decision.choice,current.equity,threshold??null) :
    previous?"Ваш ход: "+actionTitle(previous.chosenLabel)+" · Совет: "+actionTitle(previous.coachLabel):
    mine?"Сравниваю варианты хода.":game?.handOver?"Итог сохранён в истории.":folded?(room?"Ждём следующую раздачу.":"Можно пропустить ходы ботов."):"Оценю руку перед вашим ходом.";
  const basic=current && best?topicFor(options.mix.mode,best.id,current.equity,threshold??null,current.facts.street,
    best.cost>=current.facts.stack || current.facts.toCall>=current.facts.stack,best.action.type==="bet"):null;
  const topic=basic && current?.strategy && best?.id==="fold" && !current.strategy.raises ?
    current.strategy.cls.endsWith("s")?"suitedPass":"fold":
    basic && current?.strategy && !current.strategy.raises && best?.id.startsWith("raise")?"opening":
    basic && current?.draw && best?.id==="check"?"drawCheck":basic;
  const step=current?.step;
  useEffect(()=>{
    if(en || !options.sound || !topic) return;
    let timer:ReturnType<typeof setTimeout>;
    const unsubscribe=whenAudioReady(()=>{
      timer=setTimeout(()=>void playVoice(clip(topic)),180);
    });
    return ()=>{unsubscribe();clearTimeout(timer);stopVoice();};
  },[topic,step,options.sound,en]);
  if(!enabled) return <button className="coach-off" onClick={()=>room?setCoach(true):setMode("coach")}>{t("Включить тренера")}</button>;
  return <div className="coach">
    <button className="radio-prompt" disabled={!current} title={current?"Подробные расчёты":undefined} onClick={()=>{track("coach_detail");setDetail(true)}}>
      <span className="coach-copy" aria-live="polite" aria-atomic="true">
        <strong>{tip?"На что обратить внимание":en && title.startsWith("Ходит ")?"Acting: "+actor:t(title)}</strong>
        <CoachLine key={comment} text={comment} animate={options.motion && !!(current || previous || tip)}/>
        {tip?<small>Возможных ошибок: {tip.missed} из {tip.total}</small>:current && equity!=null && <small><span>{t("Эквити")} <b>≈{percent(equity)}</b></span>
          {en?<> · {current.facts.position} · {current.facts.playersInHand-1} rivals</>:current.strategy?<> · <span className="coach-position">{positions[current.facts.position]}</span><span className="coach-short">{current.facts.position==="BB"?"ББ":current.facts.position==="SB"?"МБ":current.facts.position}</span> · {current.facts.playersInHand-1} соп.</>:
            current.draw?<> · Ауты: <b>{current.draw.outs}</b> (~{current.draw.percent}%)</>:threshold!=null && <> · Колл от <b>{percent(threshold)}</b></>}</small>}
      </span>
    </button>
    <button className="coach-voice" disabled={en} aria-label="Голос тренера" aria-pressed={!en && speaking} title={speaking?"Выключить голос":"Включить голос"} onClick={()=>{
      if(!options.sound){toggle("sound");return;}
      adjust(speaking?{mode:"off"}:{mode:"all",speech:options.mix.speech||80});
    }}><CoachRadio/><Icon name={speaking?"sound":"mute"}/></button>
    <button className="switch" aria-label="Подсказки" aria-pressed={enabled} onClick={()=>room?setCoach(!enabled):setMode(enabled?"quiz":"coach")}><span className="lever"/></button>
    {detail && current && <Popup menu title={text} close={()=>setDetail(false)}>
      <div className="move-review">
        <p>{comment}</p>
        <div className="rank-strip">
          <div>Эквити<strong>≈{percent(current.equity)}</strong></div>
          <div>{threshold!=null?"Колл":"Цена чека"}<b>{current.facts.toCall}</b></div>
        </div>
        {current.strategy && <p className="note">{positions[current.facts.position]} · {current.strategy.depth} ББ · Рейзов: {current.strategy.raises}</p>}
        {current.draw && <p>{current.draw.label} · Ауты: {current.draw.outs} · К риверу ≈{current.draw.percent}%</p>}
        <Disclosure label="Варианты" icon="chart">
          <p>{current.strategy?"С учётом позиции, стека и ставок.":"Оценка в фишках без будущих ставок."}</p>
          <dl className="tiers">{current.evs.map(({id,ev})=><div key={id} className={id===current.decision.choice?"selected-move":""}>
            <dt>{actionTitle(current.menu.find(option=>option.id===id)?.label??id)}</dt>
            <dd>{current.strategy?id===current.decision.choice?"Совет":(current.decision.probabilities[id]??0)>=current.decision.confidence*.4?"Допустимо":"Не советую":ev.toLocaleString("ru-RU",{maximumFractionDigits:1,signDisplay:"exceptZero"})}</dd>
          </div>)}</dl>
          {personality && <p>{rivals[personality].hint}</p>}
        </Disclosure>
        <Disclosure label="Как считаем" icon="info">
          <p>Эквити показывает среднюю долю банка при вскрытии. Карты соперников неизвестны.</p>
          {threshold!=null && <p>Банк {current.facts.pot} · Порог колла без дальнейших ставок {percent(threshold)}</p>}
          <small>{current.decision.source==="math"?"Локальная модель":"Jev"}</small>
        </Disclosure>
      </div>
    </Popup>}
  </div>;
}

export function TableScreen({management,connected=true,league}:{management?:ReactNode;connected?:boolean;league?:{exit:()=>void;rating:number;rounds:number;friendly?:boolean}}) {
  const {settings,toggle}=useTableOptions();
  const {game,room,heroId,kind,newSession,practice,reward}=useGame();
  const done=practice.hands===SERIES_LENGTH;
  const fresh=done && !game?.handOver;
  const progress=fresh?0:practice.hands;
  const profit=fresh?0:practice.net;
  const [panel,show]=useState<"history"|"room"|"new"|"quit"|null>(null);
  useEffect(()=>{
    if(kind!=="solo" || panel!=="history") return;
    const state=useGame.getState();
    if(state.manualPause) return;
    state.togglePause();
    return ()=>{
      const current=useGame.getState();
      if(current.kind==="solo" && current.manualPause) current.togglePause();
    };
  },[kind,panel]);
  const active=kind==="solo" || (room?.started && game);
  const hero=game?.players.find(player=>player.id===heroId);
  const controls=active && (kind==="solo" || !!room?.mySeatId);
  const turn=game && !game.handOver && game.players[game.toAct]?.id===heroId;
  const deadline=room?.turnDeadline??room?.nextHandAt;
  const clock=active && room && controls ? <span className="panel-clock">{turn?"Ваш ход":game?.handOver?"Далее":"Соперник"} {deadline && <Countdown deadline={deadline}/>}</span>:null;
  return <TableOptions.Provider value={settings}><LivePanel.Provider value={clock}><main className="game-shell">
    <div className="lake-life" aria-hidden>
      <div className="lake-scene"><i className="dusk-cloud"/><i className="moon-path"/><i className="cabin"/></div>
      <i className="night-stars"/><i className="meteor"/><i className="firefly"/><i className="firefly"/>
    </div>
    <header className="toolbar">
      {league?<button className="square" aria-label="Сдаться" onClick={()=>show("quit")}><Icon name="back"/></button>:<Link href="/" className="square" aria-label="В лобби"><Icon name="back"/></Link>}
      <div className="table-title">PIXEL POKER<small>{league ? (league.friendly?"Без Elo":"Лига · "+league.rating+" Elo")+" · "+game?.handNumber+"/"+league.rounds : kind==="solo" ? "Серия "+progress+"/"+SERIES_LENGTH+" · "+(profit>0?"+":"")+profit : (room?.code??"…")+(game?" · №"+game.handNumber:"")}</small>
        {kind==="solo" && <span className="series-track"><span style={{width:progress*100/SERIES_LENGTH+"%"}}/></span>}
      </div>
      {management && active && <button className="square" onClick={()=>show("room")}>Стол</button>}
      {kind==="solo" && <button className="square restart" aria-label="Новый стол" onClick={()=>show("new")}>↻</button>}
      <button className="square" aria-label="История" onClick={()=>show("history")}><Icon name="history"/></button>
      <Controls><TableSettings toggle={toggle}/></Controls>
    </header>
    {!connected && <ConnectionIssue playing={!!active}/>}
    <PokerTable/>
    <MoveFeed/>
    <div className={"console"+(active && controls && !league && hero?" coached":"")}>
      {room?.seats.some(seat=>seat?.seatId===heroId && seat.away) && active ? <button className="key mint" onClick={()=>show("room")}>Вернуться к игре</button> :
        kind==="solo" && done && game?.handOver ? <button className="series-end" onClick={()=>show("history")}><strong>Итог серии: {profit>0?"+":""}{profit}</strong><br/>Рекорд: {practice.best} · История ›</button> :
        kind==="solo" && game?.handOver && reward ? <Link className="series-end" href="/profile">★ {reward} ›</Link> :
        !league && controls && hero && <Coach key={game?.handNumber}/>}
      {active && connected && <ActionBar/>}
      {!active && management}
      {active && !room?.mySeatId && management && <button className="key mint" onClick={()=>show("room")}>Занять место</button>}
    </div>
    {panel==="quit" && league ? <Popup title="Сдаться?" close={()=>show(null)}>
      <p>Сопернику засчитается победа. {league.friendly?"Рейтинг не изменится.":"Ваш рейтинг снизится."}</p>
      <button className="key red" disabled={!connected} onClick={()=>{show(null);league.exit()}}>Сдаться</button>
      <button className="key" onClick={()=>show(null)}>Продолжить</button>
    </Popup> : panel==="history"?<Analysis close={()=>show(null)}/> : panel && <Popup menu title={panel==="room"?"Стол":"Начать заново?"} close={()=>show(null)}>
      {panel==="room"? management : <>
        <p>Стеки и история текущего стола будут сброшены.</p>
        <button className="key gold" onClick={()=>{newSession();show(null)}}>Новый стол</button>
      </>}
    </Popup>}
  </main></LivePanel.Provider></TableOptions.Provider>;
}
