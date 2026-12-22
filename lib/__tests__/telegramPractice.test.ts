import {expect, it} from "vitest";
import {dealPractice, practiceAction, practiceScreen} from "../telegramPractice";

it("keeps daily answers and hints separate from the current hand",()=>{
  const start=dealPractice();
  const hint=practiceAction(start,"hint");
  expect(practiceScreen(hint).text).toContain("Эквити");
  const daily=practiceAction(hint,"daily");
  const answered=practiceAction(daily,"pay");
  expect(practiceScreen(answered).text).toContain("9 из 46");
  expect(practiceAction(answered,"back").game).toBe(start.game);
  expect(()=>practiceAction(start,"commit")).toThrow();
});

it("requires confirmation for an all-in",()=>{
  const start=dealPractice();
  const raise=practiceAction(start,"raise");
  const confirm=practiceAction(raise,"all_in");
  expect(confirm.game).toBe(start.game);
  expect(practiceAction(confirm,"back").game).toBe(start.game);
  expect(practiceAction(confirm,"commit").game.handOver).toBe(true);
});

it("plays six seats to completion without losing chips",()=>{
  for(let hand=1;hand<=30;hand++){
    let state=dealPractice(hand);
    for(let step=0;step<40&&!state.game.handOver;step++){
      expect(state.game.toAct).toBe(0);
      const action=practiceScreen(state).rows.flat().find(item=>["check","call","commit"].includes(item.action));
      state=practiceAction(state,action!.action);
    }
    expect(state.game.handOver).toBe(true);
    expect(state.game.players.reduce((sum,player)=>sum+player.stack,0)).toBe(1200);
    expect(practiceAction(state,"next").game.handNumber).toBe(hand+1);
  }
});
