import {expect, it} from "vitest";
import {findDuel, leagueMessage, leagueView, newLeague, presence} from "../../../lib/room/league";
import {restore, snapshot} from "./leagueSnapshot";

it("восстанавливает дуэль, но не возвращает офлайн-игроков в поиск",()=>{
  const state=newLeague();
  for(const name of ["Ada","Ben","Cat","Dan"]){
    leagueMessage(state,name,{type:"queue",name,practice:name!=="Cat"},1);
  }
  const restored=restore(JSON.parse(JSON.stringify(snapshot(state))));
  expect(findDuel(restored,"Ada")).toBe(findDuel(restored,"Ben"));
  expect(findDuel(restored,"Ada")?.friendly).toBe(true);
  for(const name of ["Cat","Dan"]){
    expect(leagueView(restored,name,0).waiting).toBe(false);
    expect(leagueView(state,name,0).waiting).toBe(true);
  }
});

it("сбрасывает автоход при потере связи",()=>{
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name,practice:true},1);
  leagueMessage(state,"Ada",{type:"auto",on:true},2);
  presence(state,"Ada",false,3);
  presence(state,"Ada",true,4);
  const seats=leagueView(state,"Ben",2).table!.seats;
  expect(seats.find(seat=>seat?.name==="Ada")).toMatchObject({auto:false,coached:true});
});
