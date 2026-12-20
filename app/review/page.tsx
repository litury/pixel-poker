"use client";
import Link from "next/link";
import {MenuDock} from "@/components/MenuDock";
import {useLocationHash} from "@/components/useLocationHash";
import {DuelReview} from "@/components/DuelReview";
import {parseReview} from "@/lib/room/review";

export default function ReviewPage(){
  const hash=useLocationHash();
  const review=parseReview(hash);
  return <main className="lab league"><section className="frame">
    <Link href="/" className="desktop-return">Лобби</Link><h1>Разбор раздачи</h1>
    {review?<DuelReview key={hash} review={review}/>:<p>Проверьте ссылку на разбор.</p>}
  </section><MenuDock/></main>;
}
