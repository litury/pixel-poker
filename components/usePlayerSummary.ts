"use client";
import {useEffect,useState} from "react";
import {loginProof} from "./platform";
import {playerToken} from "@/lib/room/identity";
import type {QuickProgress} from "@/lib/room/progress";

type Summary={rating:number;name:string|null;games:number}&Partial<QuickProgress>;

export function usePlayerSummary(summaryOnly=false){
  const [summary,update]=useState<Summary|null>();
  useEffect(()=>{
    let active:AbortController|undefined;
    async function refresh(){
      active?.abort();
      const request=new AbortController();
      active=request;
      try{
        const response=await fetch("/api/progress",{method:"POST",signal:request.signal,
          headers:{"Content-Type":"application/json"},body:JSON.stringify({...loginProof(playerToken()),summaryOnly})});
        if(!response.ok) throw new Error("Profile unavailable");
        const data=await response.json();
        if(!request.signal.aborted) update(data);
      }catch{if(!request.signal.aborted) update(previous=>previous??null);}
    }
    void refresh();
    window.addEventListener("focus",refresh);
    window.addEventListener("pixel-account-linked",refresh);
    return ()=>{
      active?.abort();
      window.removeEventListener("focus",refresh);
      window.removeEventListener("pixel-account-linked",refresh);
    };
  },[summaryOnly]);
  return summary;
}
