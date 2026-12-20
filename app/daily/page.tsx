"use client";
import Link from "next/link";
import {MenuDock} from "@/components/MenuDock";
import {useEffect,useState} from "react";
import {dailySpot} from "@/lib/daily";
import {playerToken} from "@/lib/room/identity";
import {loginProof} from "@/components/platform";
import {PlayingCard} from "@/components/cards";
import {Icon} from "@/components/arcade";
import {ShareCard} from "@/components/ShareCard";
import {MenuLoading} from "@/components/MenuLoading";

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
  if(!result && !error) return <MenuLoading label="Раздача дня"/>;
  const spot=result && dailySpot(result.day);
  const solved=result?.choice!==undefined;
  return <main className="lab league"><section className="frame daily">
    <Link href="/" className="small-link desktop-return"><Icon name="back"/>Лобби</Link>
    <h1>Раздача дня</h1>
    {error?<><p role="alert">Не удалось загрузить раздачу.</p><button className="key" onClick={()=>load()}>Попробовать снова</button></>:spot && result?<>
      <small>Тёрн · Общие карты</small>
      <div className="board">{spot.board.map(card=><PlayingCard card={card} key={card}/>)}</div>
      <small>Ваши карты</small>
      <div className="board">{spot.hole.map(card=><PlayingCard card={card} key={card}/>)}</div>
      <strong>Банк {spot.pot} · Колл {spot.cost}</strong>
      {!solved?<><p>Соперник поставил всё. Вы выиграете, только если соберёте флеш. Подходят 9 карт из 46. Стоит ли уравнять?</p>
        <div className="daily-actions">{["Сброс","Колл"].map((label,index)=>
        <button key={label} disabled={busy} className={"key "+(index?"mint":"red")} onClick={()=>load(result.day,index)}>{label}</button>)}</div></>:<>
        <strong role="status">{result.choice===spot.answer?"Верно!":"Лучший ход:"} {spot.answer?"Колл":"Сброс"}</strong>
        <p>Шанс на флеш: <b>19,6%</b> (9 из 46).<br/>Для колла нужно <b>{spot.odds.toLocaleString("ru-RU",{maximumFractionDigits:1})}%</b> ({spot.cost} из {spot.pot+spot.cost}).</p>
        <small>Ваш ответ: {result.choice?"колл":"сброс"}. Так ответили {result.same} из {result.total}.</small>
        <ShareCard title="Раздача дня" detail={result.day+" · "+(result.choice===spot.answer?"Точный ход":"Попробуй и ты")} path="/daily"/>
      </>}
    </>:<p>Загрузка…</p>}
  </section><MenuDock/></main>;
}
