"use client";
import Link from "next/link";
import {useState} from "react";
import {Disclosure,Icon,Popup,Segments} from "@/components/arcade";
import {useText} from "@/components/locale";
import {usePlayerSummary} from "@/components/usePlayerSummary";
import {chips,DAILY_CHIPS,deepTable,INITIAL_CHIPS,signed} from "@/lib/room/progress";
import {START_STACK} from "@/lib/room/protocol";
import {count} from "@/lib/analytics";

import {Trend} from "@/components/Trend";

export function ProgressStrip(){
  return <BalanceStrip progress={usePlayerSummary()}/>;
}

export function BalanceStrip({progress}:{progress:ReturnType<typeof usePlayerSummary>}){
  const {en,t}=useText();
  const wallet=progress?.wallet;
  const labels=en?{start:"Starting balance",manual:"Hand",auto:"Autoplay",daily:"Daily bonus",refill:"Refill",carry:"Carryover"}:
    {start:"Старт",manual:"Раздача",auto:"Автоход",daily:"Бонус дня",refill:"Пополнение",carry:"Перенос со стола"};
  const [open,setOpen]=useState(false);
  const [tab,select]=useState(0);
  const stats=tab?progress?.auto:progress?.manual;
  const title=en?"My chips":"Мои фишки";
  return <>
    <div className="progress-strip">
      {progress!==undefined && !wallet?<span>{t("Техасский холдем")}</span>:<button disabled={!progress} aria-label={title} onClick={()=>{
        select(0);setOpen(true);count("progress_open");
      }}><span className="chip"/><b>{wallet?chips(wallet.balance):"…"}</b></button>}
      <Link href="/ranking" prefetch={false}><Icon name="trophy"/>{progress?progress.rating+" Elo":progress===null?t("Рейтинг"):"…"}</Link>
    </div>
    {open && stats && wallet && <Popup menu title={title} close={()=>setOpen(false)}>
      <div className="progress-total">
        <strong><span className="chip"/>{chips(wallet.balance)}</strong>
        <span>{en?"Today":"Сегодня"} · UTC · {signed(wallet.today)}</span>
        <small>{en?"Play":"Игра"} {signed(wallet.played)} · {en?"Credits":"Начисления"} {signed(wallet.today-wallet.played)}</small>
      </div>
      <dl className="progress-rows">
        <div><dt>{en?"Peak balance":"Максимум фишек"}</dt><dd>{chips(wallet.peak)}</dd></div>
        <div><dt>{en?"Largest win pot":"Рекорд банка"}</dt><dd>{wallet.biggestPot?chips(wallet.biggestPot):en?"None yet":"Пока нет"}</dd></div>
      </dl>
      {wallet.balance>=deepTable.unlock?<Link className="key gold" href="/room/QUICK-DEEP">
        {en?"Table":"Стол"} 2/5 · {deepTable.stack} <span className="chip"/>
      </Link>:<small>{en?"Table 2/5 unlocks at ":"Стол 2/5 от "}{chips(deepTable.unlock)} <span className="chip"/></small>}
      <Disclosure label={en?"How it works":"Как считаем"} icon="info">
        <p>{en?"Pot record includes shared pots at their full size.":"Рекорд банка учитывает весь выигранный банк, даже если вы разделили его с соперником."}</p>
        <p>{en?`Start with ${INITIAL_CHIPS}. Table chips are part of your balance. Standard: up to ${START_STACK}. Table 2/5: ${deepTable.stack}.`:`На старте ${INITIAL_CHIPS}. На обычный стол берём до ${START_STACK}, на стол 2/5 берём ${deepTable.stack}. Они остаются частью баланса.`}</p>
        <p>{en?"Only quick hands change your balance, including autoplay.":"Учитываем только результат раздач за быстрым столом, включая автоход."}</p>
        <p>{en?`First hand on each new UTC day: +${DAILY_CHIPS}. At zero: +${START_STACK}.`:`С нового дня по UTC за первую раздачу +${DAILY_CHIPS}. При нуле +${START_STACK}.`}</p>
      </Disclosure>
      <Disclosure label={en?"Quick table results":"Итоги быстрого стола"} icon="chart">
      <Segments label={en?"Play mode":"Режим игры"} labels={en?["Manual","Autoplay"]:["Вручную","Автоход"]} index={tab}
        select={index=>{if(index && !tab) count("progress_auto");select(index);}}/>
      <div className="progress-total">
        <span>{en?"Quick table · Net chips":"Быстрый стол · За всё время"}</span>
        <strong><span className="chip"/>{signed(stats.net)}</strong>
        {stats.hands>1 && <Trend values={stats.trend}/>}
        {stats.hands>0 && <small>{en?"Hands: ":"Раздач: "}{stats.hands}{stats.hands>20 && (en?" · Last 20 shown":" · На графике последние 20")}</small>}
      </div>
      {stats.hands?<dl className="progress-rows">
        <div><dt>{en?"Last session":"Последняя сессия"} · {stats.lastHands} {en?"hands":"разд."}</dt><dd>{signed(stats.last)}</dd></div>
        <div><dt>{en?"Today":"Сегодня"} · UTC</dt><dd>{signed(stats.today)}</dd></div>
        <div><dt>{en?"Last 7 days":"За 7 дней"}</dt><dd>{signed(stats.week)}</dd></div>
        <div><dt>{en?"Best session":"Лучшая сессия"}</dt><dd>{signed(stats.best??0)}</dd></div>
      </dl>:<p className="note">{en?"Finish a hand at the quick table to see results.":"Завершите раздачу за быстрым столом, чтобы увидеть результат."}</p>}
      <p className="note">{tab?(en?"Includes autoplay and timeouts.":"Здесь раздачи с автоходом или пропуском хода."):(en?"Quick table only. No credits, autoplay or timeouts.":"Выигрыш минус потери. Без начислений, автохода и пропусков.")}</p>
      </Disclosure>
      <h3>{en?"Recent changes":"Последние операции"}</h3>
      <dl className="progress-rows">
        {wallet.entries.map((entry,index)=><div key={index}>
          <dt>{labels[entry.kind]}{entry.hand?" №"+entry.hand:""} {entry.at && <small>{new Date(entry.at).toLocaleString(en?"en-GB":"ru-RU",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})} UTC</small>}</dt>
          <dd>{signed(entry.amount)}</dd>
        </div>)}
      </dl>
    </Popup>}
  </>;
}
