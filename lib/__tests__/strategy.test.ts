import {expect,it} from "vitest";
import {applyAction,newHand} from "../game";
import {cards,fullDeck} from "../poker/cards";
import {handClass} from "../poker/ranges";
import {spotFacts,actionMenu} from "../poker/spot";
import {openingChart,preflop} from "../coach/preflop";
import {drawInfo} from "../coach/draws";
import {calculate} from "../coach/calculation";
import {emptyStats} from "../coach/types";
import {heuristicRead,grade,closestOption} from "../coach/analysis";

function table(stack=206){
  return newHand([stack,197,722,89,186,200].map((chips,index)=>({
    id:String(index),name:String(index),stack:chips,isHuman:index===0
  })),3);
}

it("covers every starting class and every concrete combination with legal actions",()=>{
  const game=table();
  const deck=fullDeck();
  expect(openingChart.size).toBe(169);
  const menu=actionMenu(game);
  const facts=spotFacts(game,0);
  for(const first of deck) for(const second of deck.slice(first+1)){
    game.players[0].hole=[first,second];
    expect(openingChart.has(handClass(first,second))).toBe(true);
    expect(menu.map(option=>option.id)).toContain(preflop(game,0,facts,menu,.2).decision.choice);
  }
});

it.each(["Tc 5c","7c 2d","Ac Qc","Ac Kc","Qc Qh","Kc Kh","Ac Ah"])("six-handed UTG %s",hand=>{
  const game=table();
  game.players[0].hole=cards(hand);
  const reads=Object.fromEntries(game.players.map(player=>[player.id,heuristicRead(emptyStats(),game,player.id)]));
  const {decision}=calculate(game,0,reads);
  const weak=hand==="Tc 5c" || hand==="7c 2d";
  expect(decision.choice).toBe(weak?"fold":"raise_small");
  if(!weak) expect(grade(decision.probabilities,"raise_medium")).not.toBe("Mistake");
});

it("changes the range by seat, depth and preceding action",()=>{
  let game=table(16);
  function pick(){
    return preflop(game,game.toAct,spotFacts(game,game.toAct),actionMenu(game),.2).decision.choice;
  }
  game.players[0].hole=cards("As Ah");
  expect(pick()).toBe("all_in");
  game=table();
  game.players[0].hole=cards("8s 7s");
  expect(pick()).toBe("fold");
  for(let turn=0;turn<3;turn++) game=applyAction(game,{type:"fold"});
  game.players[game.toAct].hole=cards("8s 7s");
  expect(pick()).toBe("raise_small");
  game=applyAction(game,{type:"raise",amount:16});
  game.players[game.toAct].hole=cards("8s 7s");
  expect(pick()).toBe("fold");
});

it("opens wider in late position across all 1326 combinations",()=>{
  let game=table();
  const deck=fullDeck();
  for(const expected of [158,246,366,582]){
    const seat=game.toAct;
    const menu=actionMenu(game);
    const facts=spotFacts(game,seat);
    let opens=0;
    for(const first of deck) for(const second of deck.slice(first+1)){
      game.players[seat].hole=[first,second];
      if(preflop(game,seat,facts,menu,.2).decision.choice!=="fold") opens++;
    }
    expect(opens).toBe(expected);
    game=applyAction(game,{type:"fold"});
  }
});

it("counts overlapping draws once and excludes completed hands",()=>{
  expect(drawInfo(cards("Ac 5c"),cards("2c 9c Kh"))).toMatchObject({outs:9,percent:35});
  expect(drawInfo(cards("8c 7c"),cards("6c 9c Kh"))).toMatchObject({outs:15});
  expect(drawInfo(cards("8c 7c"),cards("6c 9c Kc"))).toBeNull();
});

it("does not award normal opening credit to an almost all-in raise",()=>{
  const game=table();
  expect(closestOption(actionMenu(game),205,206)).toBe("all_in");
});

it("can complete T5 suited when the table folds to the small blind",()=>{
  let game=table();
  for(let turn=0;turn<4;turn++) game=applyAction(game,{type:"fold"});
  game.players[game.toAct].hole=cards("Tc 5c");
  const facts=spotFacts(game,game.toAct);
  expect(facts.position).toBe("SB");
  expect(preflop(game,game.toAct,facts,actionMenu(game),.48).decision.choice).toBe("call");
});

it("prefers a free check to speculative bluffs with seven high",()=>{
  let game=newHand(["A","B"].map(id=>({id,name:id,stack:200,isHuman:true})),1);
  game=applyAction(applyAction(game,{type:"call"}),{type:"check"});
  game.board=cards("As Kd 9c 5d 3h");
  game.players[0].hole=cards("2c 7h");
  game.street="river";
  const reads={B:heuristicRead(emptyStats(),game,"B")};
  expect(calculate(game,0,reads).decision.choice).toBe("check");
});

it("cannot fold out an opponent already all-in",()=>{
  let game=newHand(["A","B","C"].map(id=>({id,name:id,stack:id==="B"?2:200,isHuman:true})),0);
  game=applyAction(applyAction(applyAction(game,{type:"call"}),{type:"call"}),{type:"check"});
  const reads=Object.fromEntries(game.players.map(player=>[player.id,heuristicRead(emptyStats(),game,player.id)]));
  const estimates=calculate(game,game.toAct,reads).evs.filter(entry=>entry.foldEquity!==undefined);
  expect(estimates.length).toBeGreaterThan(0);
  expect(estimates.every(entry=>entry.foldEquity===0)).toBe(true);
});
