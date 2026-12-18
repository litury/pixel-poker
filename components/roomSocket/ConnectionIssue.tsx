"use client";
import {useEffect,useState} from "react";
import Link from "next/link";

export function ConnectionIssue({playing=false}:{playing?:boolean}){
  const [delayed,setDelayed]=useState(false);
  useEffect(()=>{
    const timer=setTimeout(()=>setDelayed(true),3500);
    return ()=>clearTimeout(timer);
  },[]);
  if(!delayed) return playing?<span className="notice" role="status">Восстанавливаем связь…</span>:null;
  return <div className="notice connection" role="alert">
    <strong>Нет связи с сервером</strong>
    <span>{playing?"Игра продолжается. Пытаемся вернуться…":"Пробуем подключиться снова…"}</span>
    <button className="key gold" onClick={()=>location.reload()}>Повторить</button>
    {!playing && <Link className="small-link" href="/solo">Играть с ботами</Link>}
  </div>;
}
