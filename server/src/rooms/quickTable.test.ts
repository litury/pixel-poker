import {expect,it} from "vitest";
import {applyAction,newHand} from "../../../lib/game";
import {emptyRoom} from "./index";
import {fillTable} from "./quickTable";
import {handResults} from "../progression";
import {roomView} from "./roomView";
import {TurnTimer} from "./turnTimer";
import {TURN_SECONDS} from "../../../lib/room/protocol";

it("keeps personal quick results separate and uses the stack before blinds",()=>{
  const room=emptyRoom();
  fillTable(room,new Map([["first","Ada"],["second","Ben"]]),new Set());
  const first=room.seats[0]!;
  const second=room.seats[1]!;
  room.game=newHand(room.seats.map(seat=>({
    id:seat!.seatId,name:seat!.name,stack:seat!.stack,isHuman:!seat!.isBot
  })),0);
  expect(handResults(room)).toEqual([]);
  room.game.handOver=true;
  room.game.players[0].stack=240;
  room.game.players[1].stack=160;
  first.usedAuto=true;
  first.auto=false;
  second.leaving=true;
  const results=handResults(room);
  expect(results).toHaveLength(2);
  expect(results[0]).toMatchObject({player:"first",automatic:true,net:40});
  expect(results[1]).toMatchObject({player:"second",automatic:false,net:-40});
  expect(results[1].counts).toBeUndefined();
  const view=roomView(room,"quick:1",true,first.seatId);
  expect(view.session).toEqual({hands:1,manual:0,auto:40,lastAuto:true});
  expect(view.seats[1]).not.toHaveProperty("session");
  expect(roomView(room,"quick:1",true,null).session).toBeUndefined();
  first.usedAuto=false;
  first.forced=true;
  const timedOut=handResults(room)[0];
  expect(timedOut.counts).toBeUndefined();
  expect(timedOut.automatic).toBe(true);
});

it("preserves the turn deadline through reconnects and resets it on the next action",()=>{
  const room=emptyRoom();
  fillTable(room,new Map([["first","Ada"],["second","Ben"]]),new Set());
  const seats=room.seats.filter(seat=>seat && !seat.isBot);
  room.game=newHand(seats.map(seat=>({id:seat!.seatId,name:seat!.name,stack:seat!.stack,isHuman:true})),0);
  const timer=new TurnTimer();
  const actor=seats[room.game.toAct]!;
  const deadline=1000+TURN_SECONDS*1000;
  expect(timer.scheduleNext(room,true,1000)).toBe(deadline);
  actor.connected=false;
  expect(timer.scheduleNext(room,true,2000)).toBe(deadline);
  actor.connected=true;
  expect(timer.scheduleNext(room,true,3000)).toBe(deadline);
  room.game=applyAction(room.game,{type:"call"});
  expect(timer.scheduleNext(room,true,4000)).toBe(deadline+3000);
});

it("replaces a bot only when the next hand is dealt",()=>{
  const room=emptyRoom();
  const waiting=new Map([["first","Ada"]]);
  const reservations=new Set(waiting.keys());
  fillTable(room,waiting,reservations);
  expect(room.seats.filter(seat=>seat?.isBot)).toHaveLength(5);
  const original=room.seats.map(seat=>seat!.seatId);
  room.game=newHand(room.seats.map(seat=>({
    id:seat!.seatId,name:seat!.name,stack:seat!.stack,isHuman:!seat!.isBot
  })),0);
  waiting.set("second","Ben");
  reservations.add("second");
  fillTable(room,waiting,reservations);
  expect(room.seats.map(seat=>seat!.seatId)).toEqual(original);
  room.game.handOver=true;
  fillTable(room,waiting,reservations);
  expect(room.seats.map(seat=>seat!.seatId)).toEqual(original);
  fillTable(room,waiting,reservations,true);
  expect(room.seats.filter(seat=>seat?.isBot)).toHaveLength(4);
  expect(room.tokens.first).toBe(original[0]);
  expect(room.seats[1]).toMatchObject({name:"Ben",isBot:false,coached:true});
  expect(waiting.size+reservations.size).toBe(0);
});
