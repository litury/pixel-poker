"use client";
import {useSyncExternalStore,type ReactNode} from "react";
import {gamePlatform} from "@/lib/platform";
import {telegramPreview} from "@/lib/room/telegram";
import {useText} from "@/components/locale";
import {MenuLoading} from "@/components/MenuLoading";
import {ConnectionIssue} from "@/components/roomSocket/ConnectionIssue";
import {loginProof} from "./parts/host";
import {manualPortrait,usePortrait} from "./portrait";

const changed="pixel-table-identity";
const temporary=new Map<string,string>();

function subscribe(refresh:()=>void){
  window.addEventListener(changed,refresh);
  window.addEventListener("storage",refresh);
  return ()=>{
    window.removeEventListener(changed,refresh);
    window.removeEventListener("storage",refresh);
  };
}

function preference(key:string){
  if(temporary.has(key)) return temporary.get(key)!;
  try{return localStorage.getItem(key);}catch{return null;}
}

function accountKey(id:string){return "pixel-table-identity:"+id;}

function sharing(choice:string|null){
  const shareFullName=choice==="full" || choice==="linked";
  const shareLink=choice==="linked" || choice==="name-linked";
  return {shareTelegram:choice===null || choice==="name" || shareFullName || shareLink,shareFullName,shareLink};
}

export function telegramSharing(proof:string){
  if(gamePlatform()==="vk"){
    const id=new URLSearchParams(proof).get("vk_user_id");
    return {shareVK:!!id && preference(accountKey("vk:"+id))==="photo",hidePhoto:manualPortrait("vk:"+id)};
  }
  if(gamePlatform()!=="telegram") return {};
  const preview=telegramPreview(proof);
  if(!preview) return {};
  const settings=sharing(preference(accountKey(preview.id)));
  return manualPortrait("telegram:"+preview.id)?{...settings,hidePhoto:true}:settings;
}

function snapshot(){
  const proof=loginProof("").proof;
  if(!proof) return "";
  const preview=telegramPreview(proof);
  return preview?JSON.stringify([preview,preference(accountKey(preview.id))]):"alias";
}

export function TableIdentity({children}:{children?:ReactNode}){
  if(gamePlatform()==="vk" && !children) return <VKChoice/>;
  if(gamePlatform()!=="telegram") return children??null;
  return <TelegramChoice>{children}</TelegramChoice>;
}

function VKChoice(){
  const {en}=useText();
  const portrait=usePortrait();
  const key=accountKey(portrait?.account??"");
  const active=useSyncExternalStore(subscribe,()=>preference(key)==="photo",()=>false);
  if(!portrait?.photo || portrait.manual) return null;
  return <button className="setting" aria-pressed={active} onClick={()=>{
    const value=active?"alias":"photo";
    try{localStorage.setItem(key,value);temporary.delete(key);}catch{temporary.set(key,value);}
    window.dispatchEvent(new Event(changed));
  }}><span>{en?"Show VK photo at the table":"Показывать фото VK за столом"}</span><span className="lever"/></button>;
}

function TelegramChoice({children}:{children?:ReactNode}){
  const portrait=usePortrait();
  const {en}=useText();
  const state=useSyncExternalStore(subscribe,snapshot,()=>"");
  if(!state) return children?<><MenuLoading label="Telegram"/><ConnectionIssue/></>:null;
  if(children || state==="alias") return children??null;
  const [preview,choice]=JSON.parse(state) as [NonNullable<ReturnType<typeof telegramPreview>>,string|null];
  function choose(value:"name"|"name-linked"|"full"|"linked"|"alias"){
    const key=accountKey(preview.id);
    try{localStorage.setItem(key,value);temporary.delete(key);}catch{temporary.set(key,value);}
    window.dispatchEvent(new Event(changed));
  }
  const {shareTelegram,shareFullName,shareLink}=sharing(choice);
  const label=preview.photo && !portrait?.manual?(en?"First name and photo":"Имя и фото"):(en?"First name":"Имя");
  return <>
    <button className="setting" aria-pressed={shareTelegram} onClick={()=>choose(shareTelegram?"alias":"name")}>
      <span>{label}<small>{en?"From Telegram, at your table only":"Из Telegram, только за вашим столом"}</small></span><span className="lever"/>
    </button>
    {shareTelegram && preview.fullName!==preview.name && <button className="setting" aria-pressed={shareFullName}
      onClick={()=>choose(shareFullName?(shareLink?"name-linked":"name"):(shareLink?"linked":"full"))}>
      <span>{en?"Show last name":"Показать фамилию"}</span><span className="lever"/>
    </button>}
    {shareTelegram && preview.username && <button className="setting" aria-pressed={shareLink}
      onClick={()=>choose(shareLink?(shareFullName?"full":"name"):(shareFullName?"linked":"name-linked"))}>
      <span>{en?"Share Telegram link":"Показать ссылку на Telegram"}<small>@{preview.username}</small></span><span className="lever"/>
    </button>}
  </>;
}
