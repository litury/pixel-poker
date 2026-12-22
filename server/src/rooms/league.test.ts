import {expect, it} from "vitest";
import {leagueMessage, leagueView, newLeague, presence} from "../../../lib/room/league";
import { LeaguePublisher } from "./parts";
import type { Database } from "../database";

it("повторяет загрузку скрытых профилей после сбоя базы",async()=>{
  const publisher=new LeaguePublisher();
  let attempts=0;
  const database={visibilityRevision:1,privateProfilesAsync:async()=>{
    if(++attempts===1) throw new Error("offline");
    return new Set<string>();
  }} as Database;
  const state=newLeague();
  const publish=()=>publisher.publishAsync(state,database,new Set<{token:string}>(),null,true,()=>{},()=>{});
  await expect(publish()).rejects.toThrow("offline");
  expect(publisher.needsRefresh(database)).toBe(true);
  await publish();
  expect(attempts).toBe(2);
  expect(publisher.needsRefresh(database)).toBe(false);
});

it("сбрасывает автоход при потере связи",()=>{
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name},1);
  leagueMessage(state,"Ada",{type:"auto",on:true},2);
  presence(state,"Ada",false,3);
  presence(state,"Ada",true,4);
  const seats=leagueView(state,"Ben",2).table!.seats;
  expect(seats.find(seat=>seat?.name==="Ada")).toMatchObject({auto:false,coached:true});
});
