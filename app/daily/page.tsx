"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {dailySpot} from "@/lib/daily";
import {playerToken} from "@/lib/room/identity";
import {loginProof} from "@/components/platform";
import {PlayingCard} from "@/components/cards";
import {Icon} from "@/components/arcade";
import {ShareCard} from "@/components/ShareCard";

type Result={day:string;choice?:number;total?:number;same?:number};
export default function Daily(){
  const [result,setResult]=useState<Result>();
  const [busy,wait]=useState(false);
  const [error,warn]=useState(false);
  async function load(day?:string,choice?:number){
    wait(true);
    warn(false);
    try{
      const response=await fetch("/api/daily",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...loginProof(playerToken()),day,choice})});
      if(!response.ok) throw new Error();
      setResult(await response.json());
    }catch{warn(true);}
    finally{wait(false);}
  }
  useEffect(()=>{
    const timer=setTimeout(()=>void load(),0);
    return ()=>clearTimeout(timer);
  },[]);
  const spot=result && dailySpot(result.day);
  const solved=result?.choice!==undefined;
  return <main className="lab league"><section className="frame daily">
    <Link href="/" className="small-link"><Icon name="back"/>Лобби</Link>
    <h1>Раздача дня</h1>
    {error?<button className="key" onClick={()=>load()}>Повторить запрос</button>:spot && result?<>
      <small>{result.day} UTC · Тёрн</small>
      <div className="board">{spot.board.map(card=><PlayingCard card={card} key={card}/>)}</div>
      <div className="board">{spot.hole.map(card=><PlayingCard card={card} key={card}/>)}</div>
      <strong>Банк {spot.pot} · Колл {spot.cost}</strong>
      <p>Соперник пошёл ва-банк. Считаем, что побеждают только 9 карт на флеш. Окупится ли колл?</p>
      {!solved?<div className="daily-actions">{["Пас","Колл"].map((label,index)=>
        <button key={label} disabled={busy} className={"key "+(index?"mint":"red")} onClick={()=>load(result.day,index)}>{label}</button>)}</div>:<>
        <strong>{result.choice===spot.answer?"Верно!":"Разбор"} · {spot.answer?"Колл":"Пас"}</strong>
        <p>Флеш: 9 из 46 ≈ 19,6%. Для колла нужно {spot.cost} / {spot.pot+spot.cost} ≈ {spot.odds.toFixed(1)}%.</p>
        <small>Такой же ответ: {result.same} из {result.total}</small>
        <ShareCard title="Раздача дня" detail={result.day+" · "+(result.choice===spot.answer?"Точный ход":"Попробуй и ты")} path="/daily"/>
      </>}
    </>:<p>Загрузка…</p>}
  </section></main>;
}
