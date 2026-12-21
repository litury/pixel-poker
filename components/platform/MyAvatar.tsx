"use client";
import {useEffect,useState} from "react";
import {Avatar} from "@/components/cards";
import {gamePlatform} from "@/lib/platform";
import {usePortrait,usePortraitSlot} from "./portrait";

const colors=["#494879","#873c61","#265c60","#744735","#414d87","#7b3751"];

function Monogram({name,seed}:{name:string;seed:string}){
  const hash=Array.from(seed).reduce((total,letter)=>(total*31+letter.charCodeAt(0))>>>0,0);
  const letter=name.match(/[\p{L}\p{N}]/u)?.[0]??String.fromCharCode(65+hash%26);
  return <span aria-hidden className="pixel-initial" style={{backgroundColor:colors[hash%colors.length]}}>{Array.from(letter.toUpperCase())[0]}</span>;
}

function Photo({url}:{url:string}){
  const [attempt,retry]=useState(0);
  const [status,setStatus]=useState<"pending"|"ready"|"failed">("pending");
  useEffect(()=>{
    if(status!=="failed") return;
    function reload(){
      setStatus("pending");
      retry(previous=>previous+1);
    }
    const timer=attempt<2?window.setTimeout(reload,1500*(attempt+1)):undefined;
    window.addEventListener("online",reload);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("online",reload);
    };
  },[status,attempt]);
  if(status==="failed") return null;
  return <picture><img key={attempt} src={url} alt="" decoding="async" referrerPolicy="no-referrer"
    data-ready={status==="ready"} onLoad={()=>setStatus("ready")} onError={()=>setStatus("failed")}/></picture>;
}

export function PlayerAvatar({name,photo,slot,crew=false}:{name?:string;photo?:string;slot:number;crew?:boolean}){
  if(crew || (!photo && !name)) return <Avatar slot={slot} crew={crew}/>;
  return <span className="avatar seat-portrait own-avatar" aria-hidden>
    <Monogram name={name??""} seed={name?.trim().split(/\s/)[0]||String(slot)}/>
    {photo && <Photo key={photo} url={photo}/>}
  </span>;
}

export function MyAvatar({preview=false}:{preview?:boolean}){
  const user=usePortrait();
  const slot=usePortraitSlot();
  if(!user && gamePlatform()==="telegram") return <span aria-hidden className="avatar seat-portrait own-avatar"/>;
  const show=user && (!user.manual || preview);
  return <PlayerAvatar slot={slot} photo={show?user.photo:undefined} name={show?user.name||"P":undefined}/>;
}
