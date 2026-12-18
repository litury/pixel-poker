"use client";
import Link from "next/link";
import { useState } from "react";
import {PlayingCard,Avatar} from "@/components/cards";
import {Controls} from "@/components/arcade";
import {cue,foley,playVoice} from "@/components/arcade/audio";

export default function Playground() {
  const [deal,repeat]=useState(0);
  return <main className="lab">
    <section><Link className="key" href="/">← Лобби</Link><h1 className="mr-auto">Pixel Poker / Мастерская</h1><Controls/></section>
    <section className="frame">
      <h2>Портреты и радио</h2>
      {Array.from({length:6},(_,slot)=><Avatar key={slot} slot={slot}/>)}
      <span className="radio"/><span className="chip"/>
    </section>
    <section className="frame">
      <h2>Анимации и звук</h2>
      <button className="key mint" onClick={()=>{repeat(deal+1);foley("deal")}}>Раздать</button>
      <button className="key" onClick={()=>foley("flip",3)}>Флоп</button>
      <button className="key" onClick={()=>foley("check")}>Чек</button>
      <button className="key" onClick={()=>foley("chips",30)}>Фишки</button>
      <button className="key gold" onClick={()=>{cue("win");foley("collect")}}>Победа</button>
      <button className="key" onClick={()=>cue("rare")}>Редкая рука</button>
      <button className="key" onClick={()=>cue("promotion")}>Новая лига</button>
      <button className="key" onClick={()=>cue("turn")}>Ваш ход</button>
      <button className="key" onClick={()=>cue("warning")}>Таймер</button>
      <button className="key red" onClick={()=>foley("fold")}>Сброс</button>
      <button className="key" onClick={()=>void playVoice("preview-0",true)}>Тренер</button>
      <div className="board" key={deal}>{[32,36,40,44,48].map((card,index)=><PlayingCard highlight key={card} card={card} delay={index*100}/>)}</div>
    </section>
    <section className="frame">
      <h2>Колода · 52 карты</h2>
      <PlayingCard/>
      {Array.from({length:52},(_,index)=><PlayingCard key={index} card={index%13*4+Math.floor(index/13)}/>)}
    </section>
  </main>;
}
