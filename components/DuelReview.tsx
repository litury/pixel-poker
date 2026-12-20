"use client";
import {useEffect,useState} from "react";
import {PlayingCard} from "@/components/cards";
import {copyLink,shareLink} from "./share";
import {gamePlatform} from "@/lib/platform";
import {useText} from "./locale";
import {Icon,useArcade} from "@/components/arcade";
import {playVoice,stopVoice} from "@/components/arcade/audio";
import {clip} from "@/components/arcade/audio/coach";
import {streets,type Review} from "@/lib/room/review";

const labels=["МБ","ББ","Пас","Чек","Колл","Ставка","Рейз","Олл-ин"];
const tips=["До флопа важна позиция.","Сравните цену колла с банком.","Осталась одна карта. Пересчитайте ауты.","Больше карт не будет. Оцените готовую руку."];
export function DuelReview({review}:{review:Review}){
  const {t}=useText();
  const [step,go]=useState(review.moves.length-1);
  const [notice,setNotice]=useState("");
  const {options}=useArcade();
  const [street,seat,action,added,pot]=review.moves[step];
  const end=step===review.moves.length-1;
  useEffect(()=>()=>stopVoice(),[step]);
  async function share(){
    const url=location.origin+"/review#"+encodeURIComponent(JSON.stringify(review));
    if(await shareLink(url)) return;
    try{await copyLink(url);setNotice("Ссылка скопирована");}
    catch{setNotice("Ссылка не отправлена");}
  }
  return <div className="duel-review">
    <div className="board">{review.board.slice(0,end?5:[0,3,4,5][street]).map(card=><PlayingCard card={card} key={card}/>)}</div>
    <div className="replay-caption"><strong>{t("Игрок")} {seat+1}: {t(labels[action])} {added?("+"+added):""}</strong><span>{t("Банк")} {pot}</span></div>
    <div className="steps"><button disabled={!step} onClick={()=>go(step-1)} aria-label={t("Назад")}><Icon name="back"/></button>
      {step+1} / {review.moves.length}
      <button disabled={end} onClick={()=>go(step+1)} aria-label={t("Вперёд")}><Icon name="arrow"/></button></div>
    <p>{t(tips[street])}</p>
    <div className="paired-actions">
      <button className="small-link" disabled={!options.sound || !options.mix.speech} onClick={()=>playVoice(clip(streets[street]),true)}><Icon name="voice"/>{t("Озвучить")}</button>
      {gamePlatform()!=="yandex" && <button className="small-link share-button" onClick={share}><Icon name={typeof navigator!=="undefined" && !!navigator.share?"share":"copy"}/>{t("Поделиться")}</button>}
    </div>
    <small role="status">{t(notice||"Без имён и карманных карт")}</small>
  </div>;
}
