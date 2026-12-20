"use client";
import {useEffect,useState} from "react";
import {loginProof} from "./platform/parts/host";
import {playerToken} from "@/lib/room/identity";

type Query={comparison:true}|{publicStyle:string}|{chipBoard:string[];weekly?:boolean}|{privateProfile:boolean}|{summaryOnly:false};

export async function requestProgress<Data>(query:Query,signal?:AbortSignal):Promise<Data>{
  const login=loginProof(playerToken());
  if(!login.proof) throw new Error("Missing platform login");
  const response=await fetch("/api/progress",{method:"POST",signal,
    headers:{"Content-Type":"application/json"},body:JSON.stringify({...login,...query})});
  if(!response.ok) throw new Error("Progress unavailable");
  return response.json();
}

export function useProgress<Data>(query:Query,refreshKey=false){
  const key=JSON.stringify(query);
  const [result,update]=useState<{key:string;data:Data|null}>();
  useEffect(()=>{
    let active:AbortController|undefined;
    async function refresh(){
      active?.abort();
      if(!loginProof(playerToken()).proof) return;
      const request=new AbortController();
      active=request;
      try{
        const data=await requestProgress<Data>(JSON.parse(key),request.signal);
        if(!request.signal.aborted) update({key,data});
      }catch{
        if(!request.signal.aborted) update({key,data:null});
      }
    }
    const events=["focus","pixel-account-linked","pixel-platform-ready","pixel-progress-changed"];
    const resume=()=>{if(!document.hidden) void refresh();};
    document.addEventListener("visibilitychange",resume);
    for(const event of events) window.addEventListener(event,refresh);
    void refresh();
    return ()=>{
      active?.abort();
      document.removeEventListener("visibilitychange",resume);
      for(const event of events) window.removeEventListener(event,refresh);
    };
  },[key,refreshKey]);
  return result?.key===key?result.data:undefined;
}
