import {expect, it} from "vitest";
import {leagueMessage, leagueView, newLeague, presence} from "../../../lib/room/league";
import { LeaguePublisher } from "./parts";
import type { Database } from "../database";

it("повторяет загрузку скрытых профилей после сбоя базы",async()=>{
  const publisher=new LeaguePublisher();
  let attempts=0;
  const database={visibilityRevision:1,rankedProfilesAsync:async()=>new Map(),privateProfilesAsync:async()=>{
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

it("показывает профиль лиги без ссылки и не записывает его в рейтинг",async()=>{
  const publisher=new LeaguePublisher();
  const database={visibilityRevision:1,rankedProfilesAsync:async()=>new Map([["one",{platform:"vk",displayName:"Вера"}]]),privateProfilesAsync:async()=>new Set<string>()} as Database;
  const state=newLeague();
  state.users.set("first",{id:"one",name:"Alias",rating:1000,games:1,wins:1});
  const player={token:"first",profile:{platform:"telegram" as const,displayName:"Анна",photo:"/api/portrait/test",telegramUsername:"hidden"}};
  const guest={token:"second",profile:undefined};
  const clients=new Set([player,guest]);
  const read=async()=>{
    let view:ReturnType<typeof leagueView>|undefined;
    await publisher.publishAsync(state,database,clients,null,true,()=>{},(client,data)=>{if(client===guest) view=data;});
    return view!;
  };
  const view=await read();
  expect(view.profiles?.one).toEqual({platform:"telegram",displayName:"Анна",photo:"/api/portrait/test"});
  expect(view.top[0].name).toBe("Alias");
  for(const token of ["first","second"]) leagueMessage(state,token,{type:"queue",name:token},1);
  leagueMessage(state,"second",{type:"leave"},2);
  expect((await read()).rivalPortrait).toEqual(view.profiles?.one);
  state.network.get("one")!.blocked.push(state.users.get("second")!.id);
  expect((await read()).rivalPortrait).toBeUndefined();
  state.network.get("one")!.blocked=[];
  clients.delete(player);
  expect((await read()).profiles?.one).toEqual({platform:"vk",displayName:"Вера"});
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
