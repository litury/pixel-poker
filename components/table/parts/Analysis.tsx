import { useGame,type DecisionRecord } from "@/store/game";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Disclosure,Icon,Popup,Segments} from "@/components/arcade";
import {PlayingCard} from "@/components/cards";
import {MyAvatar} from "@/components/platform/MyAvatar";
import {Trend} from "@/components/Trend";
import { actionTitle } from "./ActionBar";
import {Results,streets} from "./PokerTable";
import {Alternatives,DecisionMetrics,Exercise} from "./ReviewTools";
import {Playback} from "./Playback";
import {combinationOf} from "./feedback";
import {coachStatus} from "@/lib/coach/status";
import {plusRequest} from "@/components/plusClient";
import {useText} from "@/components/locale";
import {signed} from "@/lib/room/progress";
import {clearArchive,readArchive,type HandRecord} from "@/lib/training/archive";

const grades={Best:"Точно",Good:"Хорошо",Questionable:"Спорно",Mistake:"Проверить"};
const tone=(value:number)=>value>0?"profit":value<0?"loss":"flat";
const missed=(record:DecisionRecord)=>record.grade==="Mistake" || record.grade==="Questionable";

function TrainingReview({decisions,start}:{decisions:DecisionRecord[];start:(records:DecisionRecord[])=>void}){
  const [available,enable]=useState(false);
  const {en}=useText();
  const [remaining,setRemaining]=useState<number>();
  const [access,setAccess]=useState<"demo"|"plus"|"owner">("owner");
  const [pending,wait]=useState(false);
  const [review,show]=useState("");
  const [error,warn]=useState("");
  useEffect(()=>{
    void plusRequest({action:"status"}).then(status=>{
      if(!status.until || !status.reviews) return;
      setAccess(status.sandbox?"demo":"plus");
      setRemaining(status.remaining);
      enable(true);
    }).catch(()=>{}).finally(()=>void coachStatus().then(data=>{if(data.review) enable(true);}));
  },[]);
  const mistakes=decisions.filter(missed);
  const accurate=decisions.length-mistakes.length;
  const recent=decisions.slice(-12);
  const priority=recent.findLast(move=>move.grade==="Mistake")??recent.findLast(missed);
  async function ask(){
    wait(true);
    warn("");
    try {
      const sample=decisions.slice(-12).map(({street,chosen,coachChoice,equity,potOdds})=>({street,chosen,coachChoice,equity,potOdds}));
      const language=en?"en":"ru";
      if(access!=="owner"){
        const result=await plusRequest<{text:string}>({action:"review",decisions:sample,language});
        show(result.text);
        return;
      }
      const response=await fetch("/api/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decisions:sample,language})});
      if(!response.ok) throw new Error();
      show((await response.json()).text);
    }catch(error){
      if(error instanceof Error && error.message==="429") setRemaining(0);
      else warn(en?"Review unavailable. Try again later.":"Разбор недоступен. Повторите позже.");
    }finally{
      if(access!=="owner") void plusRequest({action:"status"}).then(status=>setRemaining(status.remaining)).catch(()=>{});
      wait(false);
    }
  }
  if(!decisions.length) return <p className="history-empty">Здесь появятся ходы с оценкой тренера.</p>;
  return <>
    <div className="accuracy">
      <strong>Удачные ходы</strong><b>{accurate}/{decisions.length}</b>
      <progress aria-label="Удачные ходы" value={accurate} max={decisions.length}/>
    </div>
    <section className="session-focus">
      <h3>Последние решения · {recent.length}</h3>
      {priority?<><p>{streets[priority.street as keyof typeof streets]} · {priority.position} · Банк {priority.pot}</p>
        <p>Вы: {actionTitle(priority.chosenLabel)} · Тренер: {actionTitle(priority.coachLabel)}</p>
        {priority.reason && <p>{priority.reason}</p>}
        <button className="small-link" onClick={()=>start([priority])}>Повторить этот ход <Icon name="arrow"/></button>
      </>:<p>В последних решениях тренер не нашёл спорных ходов.</p>}
    </section>
    {!!mistakes.length && <section><h3>Стоит повторить</h3>
      {Object.entries(streets).map(([street,label])=>{
        const group=mistakes.filter(record=>record.street===street);
        return group.length?<button className="fold-trigger" key={street} onClick={()=>start(group)}>
          <Icon name="cards"/><span>{label}</span><small>{group.length}</small><Icon name="arrow"/>
        </button>:null;
      })}
    </section>}
    <button className="key gold" onClick={()=>start(decisions.slice().reverse())}>Проверить себя</button>
    {remaining!=null && <small>{en?"Reviews left: ":"Осталось разборов: "}{remaining} · {en?"Resets":"Обновление"} 00:00 UTC</small>}
    {review?<p>{review}</p>:available && <button className="key" disabled={pending || remaining===0} onClick={ask}>{pending?(en?"Reviewing…":"Разбираю…"):access==="demo"?(en?"Demo review":"Тестовый разбор"):(en?"DeepSeek review":"Разбор DeepSeek")}</button>}
    {error && <small>{error}</small>}
  </>;
}

export function Archive({close}:{close:()=>void}){
  const [records,update]=useState(()=>[readArchive("solo"),readArchive("room")]);
  const [selected,choose]=useState(()=>!records[0].length && records[1].length?1:0);
  function clear(){
    if(!clearArchive(selected?"room":"solo")) return false;
    update(records.map((hands,index)=>index===selected?[]:hands));
    return true;
  }
  return <Analysis key={selected} close={close} archive={{records:records[selected],index:selected,choose,clear}}/>;
}

export default function Analysis({close,archive}:{close:()=>void;archive?:{records:HandRecord[];index:number;choose:(index:number)=>void;clear:()=>boolean}}) {
  const [confirm,ask]=useState(false);
  const [failed,report]=useState(false);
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
  const trend=[0];
  for(const entry of history) trend.push(trend.at(-1)!+entry.net);
  const net=trend.at(-1)!;
  const manual=history.flatMap(record=>record.decisions.filter(decision=>!decision.automatic));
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
      {quiz?<Exercise records={quiz} close={close} archive={!!archive}/>:hand?<div className="history-screen">
        <div className="hand-score"><MyAvatar/><span>{hand.replay.outcome}</span><strong className={tone(hand.net)}>{signed(hand.net)}</strong><span className="chip"/></div>
        <Playback data={hand.replay}/>
        <Results replay={hand.replay}/>
        {(archive?archive.index===0:solo) && hand.replay.outcome==="Пас" && hand.replay.board.length===5 &&
          hand.replay.moves.some(move=>move.type==="fold" && move.street!=="river" && hand.replay.names?.[move.playerId]==="Вы") &&
          <div className="fold-review"><strong>К риверу: {combinationOf([...hand.replay.hole,...hand.replay.board]).name}</strong>
            <p>Эти карты открылись позже. Оценивайте пас по тому, что знали в момент хода.</p></div>}
        {!!hand.decisions.length && <section><h3>Ваши решения</h3>
          {hand.decisions.map((decision,index)=><Disclosure key={index} icon={missed(decision)?"info":"check"}
            label={streets[decision.street as keyof typeof streets]} count={actionTitle(decision.chosenLabel)}>
            <strong className={missed(decision)?"loss":"profit"}>{decision.automatic?"Автоход":grades[decision.grade]}</strong>
            <DecisionMetrics record={decision} label={decision.chosenLabel}/>
            {decision.reason && <p>{decision.reason}</p>}
            <Alternatives record={decision}/>
          </Disclosure>)}
        </section>}
      </div>:tab?<div className="history-screen" key="training"><TrainingReview decisions={manual} start={start}/></div>:
      <div className="history-screen" key="hands">
        <div className="rank-strip">
          <MyAvatar/>
          <div>Раздачи<strong>{history.length}</strong></div>
          <div>Победы<strong>{history.filter(record=>record.replay.outcome==="Победа").length}</strong></div>
          <div>Итог<strong className={tone(net)}>{signed(net)}</strong></div>
        </div>
        {!!history.length && <div className="session-trend">
          <div><span>Пас <b>{history.filter(entry=>entry.replay.outcome==="Пас").length}</b></span>
            <span>Вскрытия <b>{history.filter(entry=>entry.replay.outcome!=="Пас" && Object.keys(entry.replay.shown??{}).length>0).length}</b></span></div>
          {history.length>1 && <Trend values={trend}/>}
        </div>}
        {!history.length && <p className="history-empty">Здесь появятся завершённые раздачи.</p>}
        {archive && manual.length>0 && <button className="key gold" onClick={()=>start(manual.slice().reverse())}>Проверить себя · {manual.length}</button>}
        {archive?<small>До 50 раздач на этом устройстве</small>:history.length===50 && <small>Статистика за последние 50 раздач</small>}
        <div>{history.slice().reverse().map((record,index)=><button className="history-row" data-hand={history.length-index} key={history.length-index} onClick={()=>inspect(record)}>
          <small>№{record.hand}</small>
          <span>{record.replay.hole.map(card=><PlayingCard key={card} card={card}/>)}</span>
          <span>{record.replay.outcome}</span>
          <b className={tone(record.net)}>{signed(record.net)}</b><Icon name="arrow"/>
        </button>)}</div>
        {archive && history.length>0 && (confirm?<div className="paired-actions">
          <button className="key" onClick={()=>ask(false)}>Отмена</button>
          <button className="key red" onClick={()=>{report(!archive.clear());ask(false)}}>Удалить {history.length}</button>
        </div>:<button className="small-link" onClick={()=>ask(true)}>Очистить этот раздел</button>)}
        {failed && <small role="alert">Не удалось очистить историю</small>}
      </div>}
    </div>
  </Popup>;
}
