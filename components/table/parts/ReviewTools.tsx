import {useEffect,useState} from "react";
import type {DecisionRecord,Replay} from "@/store/game";
import {PlayingCard} from "@/components/cards";
import {Icon,Disclosure} from "@/components/arcade";
import {cards} from "@/lib/poker/cards";
import {positions} from "@/lib/coach/preflop";
import {grade} from "@/lib/coach/analysis";
import {actionTitle} from "./ActionBar";
import {describeMove,stages} from "./TableTools";

function Faces({hole,board}:{hole:number[];board:number[]}){
  return <div className="review-cards">
    <div>{hole.map(card=><PlayingCard key={card} card={card}/>)}</div>
    <div>{board.map(card=><PlayingCard key={card} card={card}/>)}</div>
  </div>;
}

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

export function Alternatives({record}:{record:DecisionRecord}){
  return <dl className="tiers">{record.options.map(option=>{
    const best=option.id===record.coachChoice;
    const acceptable=grade(record.probabilities,option.id);
    return <div key={option.id} className={best?"selected-move":""}>
      <dt>{actionTitle(option.label)}</dt>
      <dd>{option.ev!=null?option.ev.toLocaleString("ru-RU",{maximumFractionDigits:1,signDisplay:"exceptZero"})+" фиш.":best?"Совет":["Best","Good"].includes(acceptable)?"Допустимо":"Не советую"}</dd>
    </div>;
  })}</dl>;
}

export function Exercise({records}:{records:DecisionRecord[]}){
  const [index,next]=useState(0);
  const [answer,choose]=useState<DecisionRecord["chosen"]>();
  const [sizing,raise]=useState(false);
  const record=records[index%records.length];
  const sizes=record.options.filter(option=>option.id.startsWith("raise") || option.id==="all_in");
  const basic=record.options.filter(option=>!sizes.includes(option));
  return <div className="history-screen" key={index}>
    <div className="replay-caption"><strong>{stages[record.street as keyof typeof stages]}</strong><small>{index%records.length+1}/{records.length}</small></div>
    <div className="playback exercise">
      <Faces hole={cards(record.hole)} board={cards(record.board)}/>
      <p>{positions[record.position]} · Банк {record.pot} · {record.potOdds==null?"Чек доступен":"Колл "+Math.round(record.pot*record.potOdds/(1-record.potOdds))}</p>
    </div>
      {!answer?<div className="quiz-actions">
        {sizing && <button className="square" aria-label="К действиям" onClick={()=>raise(false)}><Icon name="back"/></button>}
        {(sizing?sizes:basic).map(option=><button className={"key "+(option.id==="fold" || option.id==="all_in"?"red":sizing?"gold":"mint")} key={option.id} onClick={()=>choose(option.id)}>
          {sizing && option.id!=="all_in"?option.label.split(" ").at(-1):actionTitle(option.label)}
        </button>)}
        {!sizing && sizes.length>0 && <button className="key gold" onClick={()=>raise(true)}>{sizes[0].label.startsWith("Bet")?"Ставка":sizes[0].id==="all_in"?"Олл-ин":"Рейз"}</button>}
      </div>:
        <>
          <strong role="status">{answer===record.coachChoice?"Точно!":likely(record,answer)?"Допустимо":"Стоит повторить"} · {actionTitle(record.options.find(option=>option.id===answer)!.label)}</strong>
          {answer!==record.coachChoice && <p>Совет: {actionTitle(record.coachLabel)}</p>}
          <p>{record.reason??"Эквити ≈"+Math.round(record.equity*100)+"%"}</p>
          <Disclosure label="Варианты" icon="chart"><Alternatives record={record}/></Disclosure>
          <button className="key mint" onClick={()=>{next(index+1);choose(undefined);raise(false)}}>{records.length===1?"Повторить":"Дальше"}</button>
        </>}
    </div>
}

function likely(record:DecisionRecord,answer:DecisionRecord["chosen"]){
  return ["Best","Good"].includes(grade(record.probabilities,answer));
}
