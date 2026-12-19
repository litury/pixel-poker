import {expect,it} from "vitest";
import {advanceLeague,findDuel,leagueMessage,leagueView,newLeague,presence} from "../room/league";
import {restore,snapshot} from "@/server/src/rooms/leagueSnapshot";
import {parseReview} from "../room/review";
import {dailySpot} from "../daily";

function players(){
  const state=newLeague();
  for(const name of ["Ada","Ben"]){
    presence(state,name,true,Date.now());
    leagueMessage(state,name,{type:"queue",name},Date.now());
  }
  leagueMessage(state,"Ada",{type:"leave"},Date.now());
  return {state,first:state.users.get("Ada")!.id,second:state.users.get("Ben")!.id};
}

it("offers rematches only when the last opponent can receive them",()=>{
  const {state,second}=players();
  const ready=()=>leagueView(state,"Ada",2).social?.rematchReady;
  const now=Date.now();
  expect(ready()).toBe(true);
  presence(state,"Ben",false,now);
  expect(ready()).toBe(false);
  presence(state,"Ben",true,now);
  leagueMessage(state,"Ben",{type:"social",action:"privacy",id:second},now);
  expect(ready()).toBe(false);
  leagueMessage(state,"Ben",{type:"social",action:"privacy",id:second},now);
  leagueMessage(state,"Ben",{type:"queue",name:"Ben"},now);
  expect(ready()).toBe(false);
});

it("keeps friends mutual and excludes unranked rematches from Elo",()=>{
  const {state,first,second}=players();
  const now=Date.now();
  leagueMessage(state,"Ada",{type:"social",action:"request",id:second},now);
  expect(leagueView(restore(snapshot(state)),"Ada",2).social?.sent).toEqual([second]);
  expect(leagueView(state,"Ben",2).social?.pending[0].id).toBe(first);
  leagueMessage(state,"Ben",{type:"social",action:"request",id:first},now);
  expect(leagueView(state,"Ada",2).social?.available).toEqual([second]);
  leagueMessage(state,"Ada",{type:"social",action:"challenge",id:second},now);
  expect(leagueView(state,"Ben",2).social?.incoming[0].id).toBe(first);
  leagueMessage(state,"Ben",{type:"social",action:"accept",id:first},now);
  expect(findDuel(state,"Ada")?.friendly).toBe(true);
  leagueMessage(state,"Ben",{type:"leave"},now);
  const restored=restore(snapshot(state));
  const view=leagueView(restored,"Ada",0);
  expect(view.me).toMatchObject({rating:984,games:1,points:0});
  expect(view.result?.delta).toBe(0);
  expect(view.social?.recent[0]).toMatchObject({wins:1,meeting:{wins:1,losses:1}});
  expect(view.social?.contacts[0].id).toBe(second);
  expect(view.social?.available).toEqual([]);
  expect(JSON.stringify(view.result?.review)).not.toContain("Ada");
  expect(parseReview(encodeURIComponent(JSON.stringify(view.result?.review)))).toEqual(view.result?.review);
});

it("keeps the opponent's ranked wins separate from my wins against them",()=>{
  const {state}=players();
  expect(leagueView(state,"Ada",2).social?.recent[0]).toMatchObject({wins:1,meeting:{wins:0,losses:1}});
});

it("expires invitations, prevents bypassing a block and hides social lists",()=>{
  const {state,first,second}=players();
  const now=Date.now();
  leagueMessage(state,"Ada",{type:"social",action:"challenge",id:second},now);
  advanceLeague(state,now+60000);
  expect(()=>leagueMessage(state,"Ben",{type:"social",action:"accept",id:first},now+60001)).toThrow();
  leagueMessage(state,"Ada",{type:"social",action:"block",id:second},now);
  expect(()=>leagueMessage(state,"Ben",{type:"social",action:"request",id:first},now)).toThrow();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name},now);
  expect(state.waiting).toHaveLength(2);
  expect(leagueView(state,"Guest",3).social).toBeUndefined();
});

it("permits one reaction only after a hand",()=>{
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name},0);
  const react=()=>leagueMessage(state,"Ada",{type:"react",hand:1,face:2},1);
  expect(react).toThrow();
  const duel=findDuel(state,"Ada")!;
  leagueMessage(state,duel.ids[duel.game.toAct],{type:"act",hand:1,step:2,action:{type:"fold"}},1);
  react();
  expect(react).toThrow();
  advanceLeague(state,4501);
  expect(duel.reactions).toEqual({});
});

it("generates valid daily hands with both possible answers",()=>{
  const choices=new Set<number>();
  for(let day=1;day<=28;day++){
    const spot=dailySpot("2026-02-"+String(day).padStart(2,"0"));
    expect(new Set([...spot.hole,...spot.board]).size).toBe(6);
    choices.add(spot.answer);
  }
  expect(choices.size).toBe(2);
});
