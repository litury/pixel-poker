"use client";
import Link from "next/link";
import {useSyncExternalStore} from "react";
import {DuelReview} from "@/components/DuelReview";
import {parseReview} from "@/lib/room/review";

function subscribe(change:()=>void){
  window.addEventListener("hashchange",change);
  return ()=>window.removeEventListener("hashchange",change);
}
export default function ReviewPage(){
  const hash=useSyncExternalStore(subscribe,()=>location.hash.slice(1),()=>"");
  const review=parseReview(hash);
  return <main className="lab league"><section className="frame">
    <Link href="/">Лобби</Link><h1>Разбор раздачи</h1>
    {review?<DuelReview key={hash} review={review}/>:<p>Проверьте ссылку на разбор.</p>}
  </section></main>;
}
