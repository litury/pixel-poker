import {describe,expect,it} from "vitest";
import {advanceLeague, boards, division, findDuel, leagueMessage, leagueView, newLeague, presence, ROUNDS, standings} from "../room/league";
import {messageLimit} from "../room/limits";
import {newProfile,progress,emptyPractice,updatePractice} from "../training";

function pair(){
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name},0);
  return state;
}

describe("league",()=>{
  it("не смешивает учебную очередь с рейтингом и сохраняет реванш для новичков",()=>{
    const state=newLeague();
    for(const name of ["Ada","Ben","Cat"]){
      presence(state,name,true,0);
      leagueMessage(state,name,{type:"queue",name,practice:name!=="Ben"},1);
    }
    expect([...state.waiting]).toEqual([["Ben","ranked"]]);
    expect(findDuel(state,"Ada")?.friendly).toBe(true);
    expect(leagueView(state,"Cat",3).table?.seats.filter(seat=>seat?.coached)).toHaveLength(2);
    leagueMessage(state,"Cat",{type:"leave"},2);
    expect(state.users.get("Cat")).toMatchObject({rating:1000,games:0});
    expect(leagueView(state,"Ada",3).social?.recent[0].name).toBe("Cat");
    expect(standings(state)).toHaveLength(0);
    leagueMessage(state,"Cat",{type:"queue",name:"Cat",practice:true},3);
    presence(state,"Cat",false,4);
    expect(state.waiting.has("Cat")).toBe(false);
    leagueMessage(state,"Ada",{type:"queue",name:"Ada"},5);
    expect(findDuel(state,"Ada")?.friendly).toBe(false);
  });
  it("даёт советы обоим игрокам в рейтинге, но разрешает автоход только без Elo",()=>{
    const state=pair();
    const coached=()=>leagueView(state,"Ada",2,boards(state,"2026-01")).table!.seats.flatMap(seat=>seat?[seat.coached]:[]);
    expect(coached()).toEqual([true,true]);
    leagueMessage(state,"Ada",{type:"coach",on:false},1);
    expect(coached().sort()).toEqual([false,true]);
    leagueMessage(state,"Ada",{type:"coach",on:true},1);
    expect(coached()).toEqual([true,true]);
    expect(()=>leagueMessage(state,"Ada",{type:"auto",on:true},1)).toThrow();
    findDuel(state,"Ada")!.friendly=true;
    leagueMessage(state,"Ada",{type:"auto",on:true},1);
    const visible=()=>leagueView(state,"Ben",2,boards(state,"2026-01")).table!.seats.find(seat=>seat?.name==="Ada")?.auto;
    expect(visible()).toBe(true);
    expect(coached()).toEqual([true,true]);
    leagueMessage(state,"Ada",{type:"coach",on:false},2);
    expect(visible()).toBe(false);
    expect(()=>leagueMessage(state,"Ada",{type:"auto",on:true},3)).toThrow();
    expect(coached().sort()).toEqual([false,true]);
  });
  it("отмена поиска не сдаёт уже начавшуюся дуэль",()=>{
    const state=pair();
    leagueMessage(state,"Ada",{type:"cancelQueue"},1);
    expect(findDuel(state,"Ada")).toBeDefined();
    expect(state.users.get("Ada")?.rating).toBe(1000);
    leagueMessage(state,"Cat",{type:"queue",name:"Cat"},2);
    leagueMessage(state,"Cat",{type:"cancelQueue"},3);
    expect(state.waiting.size).toBe(0);
  });
  it("keeps friends private and rolls the season without resetting Elo",()=>{
    const state=pair();
    leagueMessage(state,"Ada",{type:"leave"},Date.UTC(2026,0,31));
    const january=boards(state,"2026-01");
    const id=january.top[0].id;
    expect(january.season[0].points).toBe(3);
    leagueMessage(state,"Ada",{type:"follow",id,enabled:true},1);
    expect(leagueView(state,"Ada",2,january).friends?.[0].id).toBe(id);
    expect(leagueView(state,"Ben",2,january).friends).toEqual([]);
    expect(boards(state,"2026-02").season).toEqual([]);
    expect(boards(state,"2026-02").top[0].rating).toBe(1016);
    expect(division(1400)).toBe("Легенда");
  });
  it("counts daily bonuses once and keeps achievement and review history",()=>{
    let profile=newProfile("day1");
    for(let index=0;index<6;index++) profile=progress(profile,2,6,false,[{street:"flop",grade:"Mistake"}],"day1");
    expect(profile.xp).toBe(110);
    expect(profile.earned).toEqual([0,3]);
    expect(profile.reviews.flop).toEqual({total:6,missed:6});
    expect(progress(profile,-1,-1,false,[],"day2")).toMatchObject({xp:115,today:1,todayWins:0,hands:7});
  });
  it("bounds limiter memory and releases expired slots",()=>{
    const limited=messageLimit(1);
    for(let count=0;count<12;count++) expect(limited("first",0)).toBe(false);
    expect(limited("first",1)).toBe(true);
    expect(limited("second",10)).toBe(true);
    expect(limited("second",2000)).toBe(false);
  });
  it("pairs once, keeps personal data private and rejects malformed coaching settings",()=>{
    const state=pair();
    const view=leagueView(state,"Ada",2);
    expect(view.table?.game?.players[1].hole).toEqual([-1,-1]);
    expect(view.table?.game?.deck).toEqual([]);
    expect(leagueView(state,"spectator",3).table).toBeUndefined();
    expect(()=>leagueMessage(state,"Ada",{type:"queue",name:"Duplicate"},1)).toThrow();
    expect(()=>leagueMessage(state,"Ada",JSON.parse('{"type":"coach","on":"false"}'),1)).toThrow();
    expect(standings(state)).toEqual([]);
  });
  it("scores a six-hand tie once and rejects stale actions",()=>{
    const state=pair();
    for(let hand=1;hand<=ROUNDS;hand++){
      const {game,ids}=findDuel(state,"Ada")!;
      const actor=ids[game.toAct];
      const fold=()=>leagueMessage(state,actor,{type:"act",hand,step:2,action:{type:"fold"}},hand*5000);
      const finalHand=fold();
      if(hand===ROUNDS){
        const view=leagueView(state,"Ada",2,boards(state),finalHand);
        expect(view.finalHand?.deck).toEqual([]);
        expect(view.finalHand?.players.find(player=>player.id!==view.me?.id)?.hole).toEqual([-1,-1]);
        expect(leagueView(state,"Guest",3,boards(state),finalHand).finalHand).toBeUndefined();
        expect(leagueView(state,"Ada",2).finalHand).toBeUndefined();
      }else expect(finalHand).toBeUndefined();
      expect(fold).toThrow();
      advanceLeague(state,hand*5000+4500);
    }
    expect(standings(state).map(entry=>[entry.rating,entry.games])).toEqual([[1000,1],[1000,1]]);
  });
  it("persists separate simultaneous matches and scores surrender",()=>{
    const state=pair();
    for(const name of ["Cat","Dan"])leagueMessage(state,name,{type:"queue",name},0);
    const restored=structuredClone(state);
    leagueMessage(restored,"Ada",{type:"leave"},1);
    expect(standings(restored).map(entry=>entry.rating)).toEqual([1016,984]);
    expect(findDuel(restored,"Cat")).toBe(findDuel(restored,"Dan"));
    expect(leagueView(restored,"Ada",4).result?.score).toBe(0);
  });
  it("allows reconnect, then finishes on timeout",()=>{
    const state=pair();
    const duel=findDuel(state,"Ben")!;
    const actor=duel.ids[duel.game.toAct];
    presence(state,actor,false,1000);
    advanceLeague(state,32000);
    presence(state,actor,true,33000);
    expect(leagueView(state,actor,2).table).toBeDefined();
    advanceLeague(state,46000);
    expect(leagueView(state,actor,2).result?.reason).toBe("timeout");
  });
  it("keeps personal practice records across series",()=>{
    let practice=emptyPractice;
    for(let index=0;index<10;index++) practice=updatePractice(practice,5);
    expect(practice.best).toBe(50);
    expect(updatePractice({...practice,decisions:12,accurate:8,xp:70},-1)).toEqual({...emptyPractice,best:50,hands:1,net:-1,completed:1});
  });
});
