import {expect, it} from "vitest";
import {leagueMessage, leagueView, newLeague, presence} from "../../../lib/room/league";

it("сбрасывает автоход при потере связи",()=>{
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name,practice:true},1);
  leagueMessage(state,"Ada",{type:"auto",on:true},2);
  presence(state,"Ada",false,3);
  presence(state,"Ada",true,4);
  const seats=leagueView(state,"Ben",2).table!.seats;
  expect(seats.find(seat=>seat?.name==="Ada")).toMatchObject({auto:false,coached:true});
});
