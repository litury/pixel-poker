"use client";
import Link from "next/link";
import {useState} from "react";
import {Icon,Popup,Segments} from "@/components/arcade";
import {useText} from "@/components/locale";
import {usePlayerSummary} from "@/components/usePlayerSummary";
import {signed} from "@/lib/room/progress";
import {count} from "@/lib/analytics";

import {Trend} from "@/components/Trend";

export function ProgressStrip(){
  const {en,t}=useText();
  const progress=usePlayerSummary();
  const [open,setOpen]=useState(false);
  const [tab,select]=useState(0);
  const stats=tab?progress?.auto:progress?.manual;
  const title=en?"Quick table results":"Итоги быстрого стола";
  return <>
    <div className="progress-strip">
      {progress!==undefined && !progress?.manual?<span>{t("Техасский холдем")}</span>:<button disabled={!progress} aria-label={title} onClick={()=>{
        select(0);setOpen(true);count("progress_open");
      }}><span className="chip"/><b>{progress?.manual?signed(progress.manual.net):"…"}</b></button>}
      <Link href="/ranking" prefetch={false}><Icon name="trophy"/>{progress?progress.rating+" Elo":progress===null?t("Рейтинг"):"…"}</Link>
    </div>
    {open && stats && <Popup menu title={en?"My results":"Мои результаты"} close={()=>setOpen(false)}>
      <Segments label={en?"Play mode":"Режим игры"} labels={en?["Manual","Autoplay"]:["Вручную","Автоход"]} index={tab}
        select={index=>{if(index && !tab) count("progress_auto");select(index);}}/>
      <div className="progress-total">
        <span>{en?"Quick table · Net chips":"Быстрый стол · Фишки"}</span>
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
      <p className="note">{tab?(en?"Includes hands with at least one automatic move.":"Здесь раздачи, где автоход сделал хотя бы один ход."):(en?"Net result, not a balance.":"Это результат, не баланс.")}</p>
      {!stats.hands && <Link className="key mint" href="/room/QUICK-PLAY">{en?"Quick table":"Быстрый стол"}</Link>}
    </Popup>}
  </>;
}
