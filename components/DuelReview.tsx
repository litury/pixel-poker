"use client";
import {useEffect,useState} from "react";
import {PlayingCard} from "@/components/cards";
import {Icon,useArcade} from "@/components/arcade";
import {playVoice,stopVoice} from "@/components/arcade/audio";
import {clip} from "@/components/arcade/audio/coach";
import {streets,type Review} from "@/lib/room/review";

const labels=["МБ","ББ","Пас","Чек","Колл","Ставка","Рейз","Олл-ин"];
const tips=["До флопа важна позиция.","Сравните цену колла с банком.","Осталась одна карта. Пересчитайте ауты.","Больше карт не будет. Оцените готовую руку."];
export function DuelReview({review}:{review:Review}){
  const [step,go]=useState(review.moves.length-1);
  const [notice,setNotice]=useState("");
  const {options}=useArcade();
  const [street,seat,action,added,pot]=review.moves[step];
  const end=step===review.moves.length-1;
  useEffect(()=>()=>stopVoice(),[step]);
  async function share(){
    const url=location.origin+"/review#"+encodeURIComponent(JSON.stringify(review));
    try{
      if(navigator.share) await navigator.share({title:"Pixel Poker",url});
      else {await navigator.clipboard.writeText(url);setNotice("Ссылка скопирована");}
    }catch{setNotice("Ссылка не отправлена");}
  }
  return <div className="duel-review">
    <div className="board">{review.board.slice(0,end?5:[0,3,4,5][street]).map(card=><PlayingCard card={card} key={card}/>)}</div>
    <div className="replay-caption"><strong>Игрок {seat+1}: {labels[action]} {added?("+"+added):""}</strong><span>Банк {pot}</span></div>
    <div className="steps"><button disabled={!step} onClick={()=>go(step-1)} aria-label="Назад"><Icon name="back"/></button>
      {step+1} / {review.moves.length}
      <button disabled={end} onClick={()=>go(step+1)} aria-label="Вперёд"><Icon name="arrow"/></button></div>
    <p>{tips[street]}</p>
    <div className="paired-actions">
      <button className="small-link" disabled={!options.sound || !options.mix.speech} onClick={()=>playVoice(clip(streets[street]),true)}><Icon name="voice"/>Озвучить</button>
      <button className="small-link" onClick={share}>Поделиться</button>
    </div>
    <small role="status">{notice||"Без имён и карманных карт"}</small>
  </div>;
}
