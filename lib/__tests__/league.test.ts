import {describe,expect,it} from "vitest";
import {advanceLeague, boards, division, findDuel, leagueMessage, leagueView, newLeague, presence, ROUNDS, standings} from "../room/league";
import {messageLimit} from "../room";
import {newProfile,progress,emptyPractice,updatePractice} from "../training";

function pair(){
  const state=newLeague();
  for(const name of ["Ada","Ben"]) leagueMessage(state,name,{type:"queue",name},0);
  return state;
}

describe("league",()=>{
  it("показывает в дуэли только публичную статистику и личную отметку", () => {
    const state = pair();
    const ben = state.users.get("Ben")!;
    ben.games = 3;
    const rival = () => leagueView(state, "Ada", 2).table?.seats.find(seat => seat?.seatId === ben.id);
    expect(rival()?.leagueStats).toMatchObject({ games: 3, saved: false });
    leagueMessage(state, "Ada", {type:"follow", id:ben.id, enabled:true}, 1);
    expect(rival()?.leagueStats?.saved).toBe(true);
    expect(leagueView(state, "Ben", 2).table?.seats.some(seat => seat?.leagueStats?.saved)).toBe(false);
    const hidden = boards(state, "2026-12", new Set(["Ben"]));
    expect(leagueView(state, "Ada", 2, hidden).table?.seats.some(seat => seat?.leagueStats)).toBe(false);
  });
  it("возвращает конечный стек без повторной выплаты банка",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    expect(duel.game).toMatchObject({sb:2,bb:5});
    duel.game.handOver=true;
    duel.game.players[0].stack=650;
    duel.game.players[1].stack=350;
    leagueMessage(state,duel.ids[1],{type:"leave"},1);
    expect(duel.ids.map(token=>leagueView(state,token,2).result?.chipDelta)).toEqual([150,-150]);
  });
  it("отменяет дуэль без списаний и Elo при одинаковом сроке отключения",()=>{
    const state=pair();
    for(const token of ["Ada","Ben"]) presence(state,token,false,1);
    advanceLeague(state,60000);
    for(const token of ["Ada","Ben"]){
      const result=leagueView(state,token,60000).result;
      expect(result).toMatchObject({reason:"void",delta:0});
      expect(result?.chipDelta).toBeUndefined();
      expect(state.users.get(token)?.games).toBe(0);
    }
  });
  it("сохраняет готовность соперника, но не отключившегося игрока",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    const game=duel.game;
    const token=duel.ids.find(id=>state.users.get(id)?.id===game.players[game.toAct].id)!;
    const hand=game.handNumber;
    leagueMessage(state,token,{type:"act",action:{type:"fold"},hand,step:game.history.length},1);
    leagueMessage(state,"Ada",{type:"deal",hand},2);
    presence(state,"Ada",false,3);
    leagueMessage(state,"Ben",{type:"deal",hand},4);
    expect(duel.readyIds).toEqual([state.users.get("Ben")!.id]);
    presence(state,"Ada",true,5);
    advanceLeague(state,5);
    expect(duel.game.handNumber).toBe(hand);
    leagueMessage(state,"Ada",{type:"deal",hand},6);
    advanceLeague(state,6);
    expect(duel.game.handNumber).toBe(hand+1);
    expect(duel.game).toMatchObject({sb:2,bb:5});
  });
  it("ускоряет только текущую раздачу по согласию обоих игроков",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    const game=duel.game;
    const token=duel.ids.find(id=>state.users.get(id)?.id===game.players[game.toAct].id)!;
    const hand=game.handNumber;
    leagueMessage(state,token,{type:"act",action:{type:"fold"},hand,step:game.history.length},1);
    const deadline=duel.deadline;
    for(const name of ["Ada","Ada"]) leagueMessage(state,name,{type:"deal",hand},2);
    leagueMessage(state,"Ben",{type:"deal",hand:hand-1},3);
    expect(duel.deadline).toBe(deadline);
    leagueMessage(state,"Ben",{type:"deal",hand},4);
    advanceLeague(state,4);
    expect(duel.game.handNumber).toBe(hand+1);
    expect(duel.readyIds).toEqual([]);
  });
  it("скрывает профиль по выбору игрока, не меняя Elo",()=>{
    const state=newLeague();
    const month="2026-01";
    for(const name of ["Ada","Ben"]){
      state.users.set(name,{id:name,name,games:1,wins:1,rating:name==="Ada"?1100:1000,month,points:3});
    }
    state.follows=new Map([["Ben",["Ada"]]]);
    const hidden=boards(state,month,new Set(["Ada"]));
    expect(hidden.top.map(entry=>[entry.id,entry.place])).toEqual([["Ben",1]]);
    expect(hidden.season.map(entry=>entry.id)).toEqual(["Ben"]);
    expect(leagueView(state,"Ben",2,hidden).friends).toEqual([]);
    expect(leagueView(state,"Ada",2,hidden).me?.rating).toBe(1100);
    const visible=boards(state,month);
    expect(visible.top[0].id).toBe("Ada");
    expect(leagueView(state,"Ben",2,visible).friends?.[0].name).toBe("Ada");
  });
  it("не отправляет старый запрос дружеской игры в рейтинг",()=>{
    const state=newLeague();
    expect(()=>leagueMessage(state,"Ada",{type:"queue",name:"Ada",practice:true},1)).toThrow();
    expect(state.waiting.size).toBe(0);
  });
  it("принимает автоход в рейтинге только после включения",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    const game=duel.game;
    const token=duel.ids.find(id=>state.users.get(id)?.id===game.players[game.toAct].id)!;
    const action={type:"act",action:{type:"fold"},hand:game.handNumber,step:game.history.length,automatic:true} as const;
    expect(()=>leagueMessage(state,token,action,1)).toThrow("Автоход недоступен");
    leagueMessage(state,token,{type:"auto",on:true},2);
    leagueMessage(state,token,action,3);
    expect(duel.usedAuto).toContain(token);
    expect(duel.friendly).toBe(false);
  });
  it("показывает автоход сопернику и выключает вместе с тренером",()=>{
    const state=pair();
    const coached=()=>leagueView(state,"Ada",2,boards(state,"2026-01")).table!.seats.flatMap(seat=>seat?[seat.coached]:[]);
    expect(coached()).toEqual([true,true]);
    leagueMessage(state,"Ada",{type:"coach",on:false},1);
    expect(coached().sort()).toEqual([false,true]);
    leagueMessage(state,"Ada",{type:"coach",on:true},1);
    expect(coached()).toEqual([true,true]);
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
  it("shares one reconnect window across all disconnects on the same turn",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    const actor=duel.ids[duel.game.toAct];
    presence(state,actor,false,1000);
    presence(state,actor,true,15000);
    presence(state,actor,false,34000);
    advanceLeague(state,34000);
    expect(duel.deadline).toBe(46000);
    presence(state,actor,true,45000);
    expect(duel.deadline).toBe(46000);
    advanceLeague(state,46000);
    expect(duel.game.history.at(-1)?.timedOut).toBe(true);
    expect(duel.reconnectUntil).toBeUndefined();
  });
  it("keeps a disconnected player in the match for 45 seconds",()=>{
    const state=pair();
    const duel=findDuel(state,"Ben")!;
    const actor=duel.ids[duel.game.toAct];
    presence(state,actor,false,1000);
    advanceLeague(state,32000);
    expect(leagueView(state,actor,2).table).toBeDefined();
    advanceLeague(state,46000);
    expect(leagueView(state,actor,2).result?.reason).toBe("timeout");
  });
  it("auto-folds once, then loses on the same player's second missed turn",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    const actor=duel.ids[duel.game.toAct];
    expect(duel.deadline).toBe(20000);
    advanceLeague(state,19999);
    expect(duel.game.history).toHaveLength(2);
    advanceLeague(state,20000);
    expect(duel.game.history.at(-1)).toMatchObject({type:"fold",timedOut:true,added:0});
    expect(leagueView(state,actor,2).table?.missedTurn).toBe(true);
    expect(standings(state)).toHaveLength(0);
    advanceLeague(state,duel.deadline);
    const opponent=duel.ids[duel.game.toAct];
    expect(opponent).not.toBe(actor);
    leagueMessage(state,opponent,{type:"act",hand:2,step:2,action:{type:"call"}},duel.deadline-1);
    advanceLeague(state,duel.deadline);
    expect(leagueView(state,actor,2).result).toMatchObject({reason:"timeout",score:0});
  });
  it("checks for free and clears the warning after a legal move",()=>{
    const state=pair();
    const duel=findDuel(state,"Ada")!;
    leagueMessage(state,duel.ids[duel.game.toAct],{type:"act",hand:1,step:2,action:{type:"call"}},100);
    const actor=duel.ids[duel.game.toAct];
    advanceLeague(state,duel.deadline);
    expect(duel.game.history.at(-1)).toMatchObject({type:"check",timedOut:true,added:0});
    expect(duel.game.street).toBe("flop");
    presence(state,actor,false,21000);
    presence(state,actor,true,24000);
    expect(duel.deadline).toBe(44000);
    expect(leagueView(state,actor,2).table?.missedTurn).toBe(true);
    leagueMessage(state,actor,{type:"act",hand:1,step:4,action:{type:"check"}},25000);
    expect(leagueView(state,actor,2).table?.missedTurn).toBe(false);
  });
  it("keeps personal practice records across series",()=>{
    let practice=emptyPractice;
    for(let index=0;index<10;index++) practice=updatePractice(practice,5);
    expect(practice.best).toBe(50);
    expect(updatePractice({...practice,decisions:12,accurate:8,xp:70},-1)).toEqual({...emptyPractice,best:50,hands:1,net:-1,completed:1});
  });
});
