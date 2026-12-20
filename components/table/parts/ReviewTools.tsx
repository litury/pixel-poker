import {useState} from "react";
import type {DecisionRecord} from "@/store/game";
import {PlayingCard} from "@/components/cards";
import {Icon,Disclosure} from "@/components/arcade";
import {cards} from "@/lib/poker/cards";
import {positions} from "@/lib/coach/preflop";
import {decisionGrade,grade} from "@/lib/coach/analysis";
import {actionTitle} from "./ActionBar";
import {stages} from "./TableTools";
import {percent} from "@/lib/room/progress";

export function Faces({hole,board}:{hole:number[];board:number[]}){
  return <div className="review-cards">
    <div>{hole.map(card=><PlayingCard key={card} card={card}/>)}</div>
    <div>{board.map(card=><PlayingCard key={card} card={card}/>)}</div>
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

type Choice=DecisionRecord["chosen"];

export function DecisionMetrics({record,label}:{record:DecisionRecord;label:string}){
  return <dl className="metric-row">
    <div><dt>Ваш ход</dt><dd>{actionTitle(label)}</dd></div>
    <div><dt>Совет</dt><dd className="profit">{actionTitle(record.coachLabel)}</dd></div>
    <div><dt>Эквити</dt><dd>≈{percent(record.equity)}</dd></div>
  </dl>;
}

function compare(record:DecisionRecord,answer:Choice){
  const selected=record.options.find(option=>option.id===answer)!;
  const advice=record.options.find(option=>option.id===record.coachChoice);
  const gap=selected.ev!=null && advice?.ev!=null?advice.ev-selected.ev:null;
  const exact=answer===record.coachChoice;
  const acceptable=["Best","Good"].includes(decisionGrade(record.options,record.pot,record.probabilities,record.coachChoice,answer));
  const difference=gap==null?"":Math.abs(gap).toLocaleString("ru-RU",{maximumFractionDigits:1});
  const note=gap==null?record.reason:exact?null:Math.abs(gap)<.05?"Оба хода почти равноценны.":
    (gap>0?"Совет":"Ваш ход")+" выгоднее примерно на "+difference+" фиш.";
  return {selected,good:exact || acceptable,label:exact?"Точно":acceptable?"Допустимо":"Можно лучше",note};
}

export function Exercise({records,close,archive}:{records:DecisionRecord[];close:()=>void;archive:boolean}){
  const [round,reset]=useState(records);
  const [answers,save]=useState<Choice[]>([]);
  const [answer,choose]=useState<Choice>();
  const [sizing,raise]=useState(false);
  const index=answers.length;
  const record=round[index];
  if(!record){
    const missed=round.filter((entry,position)=>!compare(entry,answers[position]).good);
    return <div className="history-screen quiz-end">
      <strong role="status">Тренировка завершена</strong>
      <b>{round.length-missed.length} из {round.length}</b>
      <small>Удачные решения</small>
      {Object.entries(stages).map(([street,label])=>{
        const total=round.filter(entry=>entry.street===street).length;
        if(!total) return null;
        const errors=missed.filter(entry=>entry.street===street).length;
        return <div key={street} className="decision-grade">{label}<b>{total-errors}/{total}</b></div>;
      })}
      {!!missed.length && <button className="key gold" onClick={()=>{reset(missed);save([])}}>Повторить ошибки · {missed.length}</button>}
      <button className="key mint" onClick={close}>{archive?"Готово":"За стол"}</button>
    </div>;
  }
  const sizes=record.options.filter(option=>option.id.startsWith("raise") || option.id==="all_in");
  const basic=record.options.filter(option=>!sizes.includes(option));
  const result=answer && compare(record,answer);
  return <div className="history-screen quiz" key={index}>
    <div className="accuracy"><strong>{stages[record.street as keyof typeof stages]}</strong><small>{index+1} из {round.length}</small>
      <progress aria-label="Задание" max={round.length} value={index+1}/>
    </div>
    <div className="playback exercise">
      <Faces hole={cards(record.hole)} board={cards(record.board)}/>
      <div className="spot-meta"><span>{positions[record.position]}</span><b>Банк {record.pot}</b><span>{!record.potOdds?"Чек":"Колл "+Math.round(record.pot*record.potOdds/(1-record.potOdds))}</span></div>
    </div>
    {answer && result?<div className="quiz-feedback">
      <strong className={result.good?"profit":"retry"} role="status">{result.label}</strong>
      <DecisionMetrics record={record} label={result.selected.label}/>
      {result.note && <p>{result.note}</p>}
      <Disclosure label="Сравнить ходы" icon="chart"><Alternatives record={record}/></Disclosure>
      <button className="key mint" onClick={()=>{save([...answers,answer]);choose(undefined);raise(false)}}>{index+1===round.length?"Итоги":"Далее"}</button>
    </div>:<div className="quiz-actions">
      {sizing && <button className="square" aria-label="К действиям" onClick={()=>raise(false)}><Icon name="back"/></button>}
      {(sizing?sizes:basic).map(option=><button className={"key "+(option.id==="fold" || option.id==="all_in"?"red":sizing?"gold":"mint")} key={option.id} onClick={()=>choose(option.id)}>
        {sizing && option.id!=="all_in"?option.label.split(" ").at(-1):actionTitle(option.label)}
      </button>)}
      {!sizing && sizes.length>0 && <button className="key gold" onClick={()=>sizes.length===1?choose(sizes[0].id):raise(true)}>{sizes.length===1?actionTitle(sizes[0].label):sizes[0].label.startsWith("Bet")?"Ставка":"Рейз"}</button>}
    </div>}
  </div>;
}
