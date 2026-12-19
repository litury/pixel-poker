import { useGame,type DecisionRecord } from "@/store/game";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Disclosure,Icon,Popup,Segments} from "@/components/arcade";
import {PlayingCard} from "@/components/cards";
import { actionTitle } from "./ActionBar";
import {Results,streets} from "./PokerTable";
import {Alternatives,Exercise,Playback} from "./ReviewTools";
import {readArchive,type HandRecord} from "@/lib/training/archive";

const grades={Best:"Точно",Good:"Хорошо",Questionable:"Спорно",Mistake:"Проверить"};
const signed=(value:number)=>value>0?"+"+value:String(value);
const tone=(value:number)=>value>0?"profit":value<0?"loss":"flat";
const missed=(record:DecisionRecord)=>record.grade==="Mistake" || record.grade==="Questionable";

function TrainingReview({decisions,start}:{decisions:DecisionRecord[];start:(records:DecisionRecord[])=>void}){
  const [available,enable]=useState(false);
  const [pending,wait]=useState(false);
  const [review,show]=useState("");
  const [error,warn]=useState("");
  useEffect(()=>{
    void fetch("/api/status").then(response=>response.json()).then(data=>enable(!!data.review)).catch(()=>{});
  },[]);
  const mistakes=decisions.filter(missed);
  const accurate=decisions.length-mistakes.length;
  async function ask(){
    wait(true);
    warn("");
    try {
      const response=await fetch("/api/review",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(decisions.slice(-12).map(({street,chosen,coachChoice,equity,potOdds})=>({street,chosen,coachChoice,equity,potOdds})))});
      if(!response.ok) throw new Error();
      show((await response.json()).text);
    }catch{warn("Разбор недоступен. Повторите через минуту.");}
    finally{wait(false);}
  }
  if(!decisions.length) return <p className="history-empty">Здесь появятся ходы с оценкой тренера.</p>;
  return <>
    <div className="accuracy">
      <strong>Удачные ходы</strong><b>{accurate}/{decisions.length}</b>
      <progress aria-label="Удачные ходы" value={accurate} max={decisions.length}/>
    </div>
    {!!mistakes.length && <section><h3>Стоит повторить</h3>
      {Object.entries(streets).map(([street,label])=>{
        const group=mistakes.filter(record=>record.street===street);
        return group.length?<button className="fold-trigger" key={street} onClick={()=>start(group)}>
          <Icon name="cards"/><span>{label}</span><small>{group.length}</small><Icon name="arrow"/>
        </button>:null;
      })}
    </section>}
    <button className="key gold" onClick={()=>start(decisions.slice().reverse())}>Проверить себя</button>
    {review?<p>{review}</p>:available && <button className="key" disabled={pending} onClick={ask}>{pending?"Разбираю…":"Разбор DeepSeek"}</button>}
    {error && <small>{error}</small>}
  </>;
}

export function Archive({close}:{close:()=>void}){
  const [records]=useState(()=>[readArchive("solo"),readArchive("room")]);
  const [selected,choose]=useState(()=>!records[0].length && records[1].length?1:0);
  return <Analysis key={selected} close={close} archive={{records:records[selected],index:selected,choose}}/>;
}

export default function Analysis({close,archive}:{close:()=>void;archive?:{records:HandRecord[];index:number;choose:(index:number)=>void}}) {
  const current=useGame(state=>state.history);
  const history=archive?.records??current;
  const solo=useGame(state=>state.kind==="solo") && !archive;
  const [tab,select]=useState(0);
  const [hand,inspect]=useState<typeof history[number]>();
  const [quiz,start]=useState<DecisionRecord[]>();
  const root=useRef<HTMLDivElement>(null);
  const scroll=useRef(0);
  const source=useRef<string>("");
  const detail=!!(hand || quiz);
  useLayoutEffect(()=>{
    const dialog=root.current?.closest("dialog");
    if(!dialog) return;
    dialog.scrollTop=detail?0:scroll.current;
    if(detail) dialog.querySelector<HTMLButtonElement>(".panel-back")?.focus({preventScroll:true});
    else if(source.current) {
      Array.from(dialog.querySelectorAll("button")).find(button=>button.dataset.hand===source.current || button.textContent===source.current)?.focus({preventScroll:true});
      source.current="";
    }
  },[detail,tab]);
  const net=history.reduce((sum,entry)=>sum+entry.net,0);
  const back=()=>{inspect(undefined);start(undefined);};
  return <Popup menu title={hand?"Раздача №"+hand.hand:quiz?"Тренировка":"История"} close={close} back={detail?back:undefined}>
    <div className="hand-history" ref={root} onClickCapture={event=>{
      if(detail) return;
      const button=(event.target as Element).closest("button");
      if(!button || button.closest(".segments")) return;
      scroll.current=event.currentTarget.closest("dialog")?.scrollTop??0;
      source.current=button.dataset.hand??button.textContent??"";
    }}>
      {!detail && archive && <Segments label="Режим" labels={["С ботами","Онлайн"]} index={archive.index} select={archive.choose}/>}
      {!detail && solo && <Segments label="История" labels={["Раздачи","Тренировка"]} index={tab} select={index=>{scroll.current=0;select(index)}}/>}
      {quiz?<Exercise records={quiz}/>:hand?<div className="history-screen">
        <div className="hand-score"><span>{hand.replay.outcome}</span><strong className={tone(hand.net)}>{signed(hand.net)}</strong><span className="chip"/></div>
        <Playback data={hand.replay}/>
        <Results replay={hand.replay}/>
        {!!hand.decisions.length && <section><h3>Ваши решения</h3>
          {hand.decisions.map((decision,index)=><Disclosure key={index} icon={missed(decision)?"info":"check"}
            label={streets[decision.street as keyof typeof streets]} count={actionTitle(decision.chosenLabel)}>
            <div className="decision-grade"><strong className={missed(decision)?"loss":"profit"}>{decision.automatic?"Автоход":grades[decision.grade]}</strong><span>Эквити ≈{Math.round(decision.equity*100)}%</span></div>
            {decision.chosenLabel!==decision.coachLabel && <p>Совет: {actionTitle(decision.coachLabel)}</p>}
            {decision.reason && <p>{decision.reason}</p>}
            <Alternatives record={decision}/>
          </Disclosure>)}
        </section>}
      </div>:tab?<div className="history-screen" key="training"><TrainingReview decisions={history.flatMap(record=>record.decisions.filter(decision=>!decision.automatic))} start={start}/></div>:
      <div className="history-screen" key="hands">
        <div className="rank-strip">
          <div>Раздачи<strong>{history.length}</strong></div>
          <div>Победы<strong>{history.filter(record=>record.replay.outcome==="Победа").length}</strong></div>
          <div>Итог<strong className={tone(net)}>{signed(net)}</strong></div>
        </div>
        {!history.length && <p className="history-empty">Здесь появятся завершённые раздачи.</p>}
        {archive?<small>{archive.index?"До 50 раздач в этой вкладке":"До 50 раздач в этом браузере"}</small>:history.length===50 && <small>Статистика за последние 50 раздач</small>}
        <div>{history.slice().reverse().map((record,index)=><button className="history-row" data-hand={history.length-index} key={history.length-index} onClick={()=>inspect(record)}>
          <small>№{record.hand}</small>
          <span>{record.replay.hole.map(card=><PlayingCard key={card} card={card}/>)}</span>
          <span>{record.replay.outcome}</span>
          <b className={tone(record.net)}>{signed(record.net)}</b><Icon name="arrow"/>
        </button>)}</div>
      </div>}
    </div>
  </Popup>;
}
