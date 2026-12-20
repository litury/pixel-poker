"use client";
import {useShallow} from "zustand/react/shallow";
import {useEffect,useRef,useState} from "react";
import {useGame,type DecisionRecord} from "@/store/game";
import {actionTitle} from "./ActionBar";
import {Disclosure,Popup,Icon,useArcade} from "@/components/arcade";
import {readProfile,trainingTip} from "@/lib/training";
import { rivals } from "@/lib/game/bots";
import { track } from "@/lib/analytics";
import {clip,topicFor} from "@/components/arcade/audio/coach";
import {useText} from "@/components/locale";
import {positions} from "@/lib/coach/preflop";
import type {HandRecord} from "@/lib/training/archive";
import {playVoice,stopVoice,watchVoice,whenAudioReady} from "@/components/arcade/audio";
const percent=(value:number)=>Math.round(value*100)+"%";

function sessionNote(history:HandRecord[],en:boolean){
  const hands=history.slice(-20).filter(record=>!record.decisions.some(move=>move.automatic));
  if(hands.length<5) return;
  const folds=hands.filter(record=>record.replay.outcome==="Пас").length;
  const net=hands.reduce((total,record)=>total+record.net,0);
  const change=(net>0?"+":"")+net;
  if(hands.at(-1)?.replay.outcome==="Пас"){
    const position=hands.at(-1)?.decisions[0]?.position;
    const similar=position?hands.filter(record=>record.decisions[0]?.position===position):[];
    if(position && similar.length>=4){
      const count=similar.filter(record=>record.decisions.some(move=>move.street==="preflop" && move.chosen==="fold")).length;
      return position+(en?" · Preflop folds: ":" · Пас до флопа: ")+count+"/"+similar.length;
    }
    return en?"Folded "+folds+" of "+hands.length+" hands.":"Пас в "+folds+" из "+hands.length+" раздач.";
  }
  return en?hands.length+" hands: "+change+" chips.":"За "+hands.length+" раздач: "+change+" фишек.";
}

function explain(choice:DecisionRecord["coachChoice"],equity:number,threshold:number|null){
  if(choice==="check") return "Можно не ставить и остаться в игре.";
  if(choice==="fold") return threshold!=null && equity<threshold?"Колл слишком дорог.":"Лучше сохранить фишки.";
  if(choice==="call") return threshold!=null && equity>=threshold?"Шансов хватает для колла.":"Уравняйте ставку без повышения.";
  if(choice==="all_in") return "Поставьте все оставшиеся фишки.";
  return equity>=.5?"Сильная рука. Можно увеличить банк.":"Ставка может заставить соперников сбросить карты.";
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

export function Coach({ranked,auto,setAuto}:{ranked:boolean;auto:boolean;setAuto:(on:boolean)=>void}) {
  const {en,t,playerName}=useText();
  const history=useGame(state=>state.history);
  const [game,mode,advice,coachOn,setMode,heroId,setCoach,room,decisions,seats]=useGame(useShallow(state=>[
    state.game,state.mode,state.advice,state.coachOn,state.setMode,
    state.heroId,state.setCoach,state.room,state.decisions,state.seats,
  ] as const));
  const {options,adjust}=useArcade();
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
  const acting=game?.players[game.toAct];
  const actor=acting && playerName(acting);
  const grades={Best:"Точный ход",Good:"Хороший ход",Questionable:"Спорный ход",Mistake:"Возможная ошибка"};
  const goodFold=folded && decisions.at(-1)?.grade==="Best";
  const title=!enabled?"Тренер":current?text:mine?"Считаю шансы…":goodFold?"Верный пас":previous?grades[previous.grade]:game?.handOver?"Раздача завершена":folded?"Вы сбросили":"Ходит "+actor;
  const aggressor=current && game?.history.findLast(entry=>entry.street===game.street && entry.playerId!==heroId && ["raise","bet","allin"].includes(entry.type));
  const rival=!room && aggressor && game?.players.find(player=>player.id===aggressor.playerId);
  const personality=rival && !rival.folded && seats.find(seat=>seat.id===rival.id)?.personality;
  const focus=enabled && !room && game?.handOver ? trainingTip(readProfile().reviews) : null;
  const tip=!en && focus && decisions.some(entry=>entry.street===focus.street) ? focus : null;
  const englishComment=current ? threshold!=null && threshold>0?"Break-even equity: "+percent(threshold):
    best?.id==="check"?"No need to bet here.":"Consider your position and stack.":
    previous?"Your play: "+previous.chosenLabel+" · Coach: "+previous.coachLabel:mine?"Comparing actions…":"Waiting for the next decision.";
  const [intro]=useState(()=>!room && !en && !auto && readProfile().hands<3);
  const reason=intro && best?.id.startsWith("raise")?"Рейз повышает ставку. Выберите сумму.":
    current?.strategy?.cls.endsWith("s") && best?.id==="fold" && !current.strategy.raises
    ?"Одной масти мало для входа.":current?.strategy?.reason;
  const lesson=intro && !auto && !room && !en && !current && !mine && !folded && !game?.handOver ?
    game?.street==="preflop"?"Две нижние карты только ваши. МБ и ББ уже в банке.":game?.street==="flop"?"Три карты в центре общие для всех.":null:null;
  const insight=enabled && !auto && !room && !tip && game?.handOver && game.handNumber%5===0
    ?sessionNote(history,en):undefined;
  const comment=insight??lesson??(en?englishComment:tip?tip.text:current ? reason??explain(current.decision.choice,current.equity,threshold??null) :
    previous?intro?"Откройте историю для разбора ходов.":"Ваш ход: "+actionTitle(previous.chosenLabel)+" · Совет: "+actionTitle(previous.coachLabel):
    mine?"Сравниваю ходы.":game?.handOver?"Результат в истории.":folded?(room?"Ждём следующую раздачу.":"Можно пропустить ходы ботов."):"Подскажу, когда придёт ваш ход.");
  const basic=current && best?topicFor(options.mix.mode,best.id,current.equity,threshold??null,current.facts.street,
    best.cost>=current.facts.stack || current.facts.toCall>=current.facts.stack,best.action.type==="bet"):null;
  const topic=basic && current?.strategy && best?.id==="fold" && !current.strategy.raises ?
    current.strategy.cls.endsWith("s")?"suitedPass":"fold":
    basic && current?.strategy && !current.strategy.raises && best?.id.startsWith("raise")?"opening":
    basic && current?.draw && best?.id==="check"?"drawCheck":basic;
  const step=current?.step;
  useEffect(()=>{
    if(!speaking || !topic) return;
    let timer:ReturnType<typeof setTimeout>;
    const unsubscribe=whenAudioReady(()=>{
      timer=setTimeout(()=>void playVoice(clip(topic)),180);
    });
    return ()=>{unsubscribe();clearTimeout(timer);stopVoice();};
  },[topic,step,speaking,en]);
  return <div className="coach">
    <button className="radio-prompt" disabled={!current} title={current?t("Подробные расчёты"):undefined} onClick={()=>{track("coach_detail");setDetail(true)}}>
      <span className="coach-copy" aria-live="polite" aria-atomic="true">
        <strong>{tip?"Разбор":en && title.startsWith("Ходит ")?"Acting: "+actor:t(title)}{current && intro && !en && !auto && <span className="intro-tip"> · Почему? ›</span>}</strong>
        {enabled?<CoachLine key={comment} text={comment} animate={options.motion && !!(current || previous || tip)}/>:<span>{en?"Tips off":"Подсказки выключены"}</span>}
        {tip?<small>Возможных ошибок: {tip.missed} из {tip.total}</small>:current && equity!=null && <small><span>{t("Эквити")} <b>≈{percent(equity)}</b></span>
          {en?<> · {current.facts.position} · {current.facts.playersInHand-1} {current.facts.playersInHand===2?"rival":"rivals"}</>:threshold!=null && threshold>0?<> · Колл от <b>{percent(threshold)}</b></>:
            current.draw?<> · Ауты: <b>{current.draw.outs}</b></>:<> · {current.facts.playersInHand-1} соп.</>} ›</small>}
      </span>
    </button>
    <button className="coach-voice" aria-label={t("Голос тренера")} aria-pressed={speaking} title={t(speaking?"Выключить голос":"Включить голос")} onClick={()=>{
      adjust(speaking?{mode:"off"}:{mode:"all",speech:options.mix.speech||80},!speaking);
    }}><CoachRadio/><Icon name={speaking?"sound":"mute"}/></button>
    <div className="coach-switches">
      <button className="switch" aria-label={t("Подсказки")} aria-pressed={enabled} onClick={()=>{
        if(auto) setAuto(false);
        if(room) setCoach(!enabled);
        else setMode(enabled?"quiz":"coach");
      }}><span className="lever"/>{t("Совет")}</button>
      {!ranked && room?.allowAuto!==false && <button className="switch" disabled={!enabled} aria-label={t("Автоход")} aria-pressed={auto} onClick={()=>setAuto(!auto)}><span className="lever"/>{t("Авто")}</button>}
    </div>
    {detail && current && <Popup menu title={text} close={()=>setDetail(false)}>
      <div className="move-review">
        <p>{comment}</p>
        <div className="rank-strip">
          <div>{t("Эквити")}<strong>≈{percent(current.equity)}</strong></div>
          <div>{t(threshold?"Для колла":"Чек")}<b>{threshold?percent(threshold):t("Бесплатно")}</b></div>
        </div>
        {!!threshold && <p className="note">{en?<>Call {current.facts.toCall}. The threshold excludes future bets. Position and potential raises matter too.</>:<>Колл {current.facts.toCall}. Порог без будущих ставок. Позиция и возможные рейзы тоже влияют на решение.</>}</p>}
        {current.strategy && <p className="note">{en?current.facts.position:positions[current.facts.position]} · {current.strategy.depth} {t("ББ")} · {en?"Raises":"Рейзов"}: {current.strategy.raises}</p>}
        {current.draw && <p>{t(current.draw.label)} · {t("Ауты:")} {current.draw.outs} · {en?"By the river":"К риверу"} ≈{current.draw.percent}%</p>}
        <Disclosure label={t("Варианты")} icon="chart">
          <p>{en?current.strategy?"Based on position, stacks and bets.":"Chip estimates exclude future bets.":current.strategy?"С учётом позиции, стека и ставок.":"Оценка в фишках без будущих ставок."}</p>
          <dl className="tiers">{current.evs.map(({id,ev})=><div key={id} className={id===current.decision.choice?"selected-move":""}>
            <dt>{en?current.menu.find(option=>option.id===id)?.label??id:actionTitle(current.menu.find(option=>option.id===id)?.label??id)}</dt>
            <dd>{current.strategy?id===current.decision.choice?en?"Best":"Совет":t((current.decision.probabilities[id]??0)>=current.decision.confidence*.4?"Допустимо":"Не советую"):ev.toLocaleString(en?"en-US":"ru-RU",{maximumFractionDigits:1,signDisplay:"exceptZero"})}</dd>
          </div>)}</dl>
          {!en && personality && <p>{rivals[personality].hint}</p>}
        </Disclosure>
        <Disclosure label={t("Как считаем")} icon="info">
          <p>{en?"Equity is your average share of the pot at showdown. Opponents’ cards are unknown.":"Эквити показывает, какая доля банка в среднем достанется вам при вскрытии. Карты соперников неизвестны."}</p>
          {threshold!=null && <p>{t("Банк")} {current.facts.pot} · {en?"Break-even equity before future bets":"Порог колла без дальнейших ставок"} {percent(threshold)}</p>}
          <small>{current.decision.source==="math"?t("Локальная модель"):"Jev"}</small>
        </Disclosure>
      </div>
    </Popup>}
  </div>;
}
