import {loginProof} from "./platform/parts/host";
import {playerToken} from "@/lib/room/identity";
import type {PlusStatus} from "@/lib/plus";
import {gamePlatform} from "@/lib/platform";

type Order={id:string;days:number;action:"create"|"activate"|"refund"};
export async function plusRequest<Data=PlusStatus>(command:Order|{action:"status"}|{action:"review";decisions:unknown;language:"ru"|"en"}){
  if(gamePlatform()==="yandex") throw new Error("Plus unavailable on this platform");
  const response=await fetch("/api/plus",{method:"POST",headers:{"Content-Type":"application/json"},
    signal:AbortSignal.timeout(20000),body:JSON.stringify({...loginProof(playerToken()),...command})});
  if(!response.ok) throw new Error(String(response.status));
  return await response.json() as Data;
}
