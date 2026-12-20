import {expect,it} from "vitest";
import {applyAction,newHand} from "../game";
import {handCounts,playStyle} from "../room/playStats";

const deal=()=>newHand(["first","second"].map(id=>({id,name:id,stack:100,isHuman:true})),0);

it("distinguishes an all-in call from a raise",()=>{
  const game=applyAction(applyAction(deal(),{type:"allin"}),{type:"call"});
  expect(handCounts(game,"first")).toMatchObject({entries:1,raises:1,shows:1});
  expect(handCounts(game,"second")).toMatchObject({entries:1,raises:0,shows:1});
});

it("does not count the blinds as voluntary entries",()=>{
  const game=applyAction(deal(),{type:"fold"});
  expect(handCounts(game,"first")).toMatchObject({folds:1,entries:0,shows:0});
  expect(handCounts(game,"second")).toMatchObject({entries:0,steals:1,shows:0});
});

it("counts a shared or side pot once per showdown",()=>{
  const game=applyAction(applyAction(deal(),{type:"allin"}),{type:"call"});
  const pot=game.results![0];
  game.results=[{...pot,winners:["second"]},{...pot,winners:["first","second"]}];
  expect(handCounts(game,"first").wins).toBe(1);
  expect(handCounts(game,"second").wins).toBe(1);
});

it("requires a sample and distinguishes table formats",()=>{
  const stats={...handCounts(deal(),"first"),hands:49,entries:14,raises:7};
  expect(playStyle(stats,"duel")).toBeUndefined();
  stats.hands++;
  expect(playStyle(stats,"duel")).toBe("guard");
  expect(playStyle(stats,"quick")).toBe("balance");
});
