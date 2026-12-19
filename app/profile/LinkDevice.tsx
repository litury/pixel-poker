"use client";
import {useEffect,useState} from "react";
import {Disclosure} from "@/components/arcade";
import {loginProof} from "@/components/platform";
import {playerToken} from "@/lib/room/identity";

export function LinkDevice(){
  const [code,show]=useState("");
  const [input,edit]=useState("");
  const [status,notify]=useState("");
  const [busy,wait]=useState(false);
  useEffect(()=>{
    if(!code) return;
    const timer=setTimeout(()=>show(""),300000);
    return ()=>clearTimeout(timer);
  },[code]);
  async function submit(action:"issue"|"redeem"){
    wait(true);
    notify("");
    show("");
    try{
      const response=await fetch("/api/account/link",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...loginProof(playerToken()),action,code:input.trim().toLowerCase()})});
      if(!response.ok) return notify(response.status===409?"На этом устройстве уже есть сетевой аккаунт.":response.status===410?"Код неверный или устарел.":"Не удалось подтвердить вход.");
      if(action==="issue") show((await response.json()).code);
      else {edit("");notify("Устройство подключено. Откройте рейтинг.");}
    }catch{notify("Нет связи с сервером.");}
    finally{wait(false);}
  }
  return <Disclosure label="Связать устройства" icon="lock">
    <p>Откройте свой рейтинг и список друзей на другом устройстве. Тренировки останутся здесь.</p>
    <button className="key" disabled={busy} onClick={()=>submit("issue")}>Получить код</button>
    {code && <><p>Код действует 5 минут. Никому его не сообщайте: он даёт доступ к аккаунту.</p><code style={{userSelect:"all"}}>{code}</code></>}
    <p>На новом устройстве введите код до первой игры онлайн.</p>
    <input aria-label="Код привязки" autoComplete="off" placeholder="Одноразовый код" value={input} onChange={event=>edit(event.target.value)} maxLength={20}/>
    <button className="key mint" disabled={busy || input.length!==20} onClick={()=>submit("redeem")}>Подключить</button>
    <p role="status">{status}</p>
  </Disclosure>;
}
