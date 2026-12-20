import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { makeRoomCode } from "../../lib/room/protocol";
import { LEAGUE } from "../../lib/room/league";
import { connectAsync } from "./client";

const PORT = 18791;
const DATABASE = process.env.TEST_DATABASE_URL;

async function startAsync() {
  const child = spawn(process.execPath, ["--import","tsx","server/src/index.ts"], {
    env: {...process.env, DATABASE_URL:DATABASE, API_PORT:String(PORT), API_HOST:"127.0.0.1",
      APP_ORIGINS:"http://127.0.0.1:" + PORT, ALLOW_GUESTS:"true"},
    stdio:["ignore","pipe","inherit"],
  });
  const ready = await Promise.race([once(child.stdout,"data"), once(child,"exit")]);
  assert.match(String(ready[0]), /Pixel Poker API/);
  return async () => {
    const done = once(child, "exit");
    child.kill("SIGTERM");
    assert.equal((await done)[0], 0);
  };
}

test("возврат в комнату и лигу после перезапуска", {timeout:30000}, async () => {
  assert.ok(DATABASE && new URL(DATABASE).pathname.endsWith("_test"), "Укажите отдельную TEST_DATABASE_URL с суффиксом _test");
  let stopAsync = await startAsync();
  const code = makeRoomCode();
  const first = randomUUID();
  const second = randomUUID();
  try {
    const post=(path:string,proof:string,body:object)=>fetch("http://127.0.0.1:"+PORT+"/api/"+path,{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider:"web",proof,...body}),
    });
    const {day}=await (await post("daily",first,{})).json();
    const vote=await (await post("daily",first,{day,choice:1})).json();
    assert.equal(vote.choice,1);
    const {code:linkCode}=await (await post("account/link",first,{action:"issue"})).json();
    const device=randomUUID();
    const redeem={action:"redeem",code:linkCode};
    assert.equal((await post("account/link",device,redeem)).status,204);
    assert.equal((await post("account/link",randomUUID(),redeem)).status,410);
    assert.deepEqual(await (await post("daily",device,{day,choice:0})).json(),vote);
    const metric=(body:unknown)=>fetch("http://127.0.0.1:"+PORT+"/api/metrics",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
    });
    const visitor=randomUUID();
    const counter=(body:unknown)=>fetch("http://127.0.0.1:"+PORT+"/api/counters",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
    });
    const totals=async()=>{
      const client=new pg.Client({connectionString:DATABASE});
      await client.connect();
      try{
        const result=await client.query("SELECT event,sum(hits)::int AS hits FROM poker_daily GROUP BY event");
        return Object.fromEntries(result.rows.map(row=>[row.event,row.hits]));
      }finally{await client.end();}
    };
    const baseline=await totals();
    assert.equal((await counter({platform:"web",event:"visit",visitor})).status,400);
    assert.equal((await counter({platform:"server",event:"match_end"})).status,400);
    assert.equal((await counter({platform:"web",event:"match_end"})).status,400);
    assert.equal((await counter({platform:"web",event:"first_action",elapsed:1234})).status,400);
    assert.equal((await counter({platform:"web",event:"visit"})).status,204);
    assert.equal((await metric({visitor,event:"visit"})).status,204);
    assert.equal((await metric({visitor,event:"first_action",elapsed:1250})).status,204);
    assert.equal((await metric({visitor,event:"first_action",elapsed:750})).status,204);
    assert.equal((await metric({visitor,event:"visit",name:"Guest"})).status,400);
    assert.equal((await metric({visitor,event:"unknown"})).status,400);
    assert.equal((await metric({visitor,event:"visit",elapsed:-1})).status,400);
    const host = await connectAsync(PORT, code, first);
    await host.waitAsync(packet => packet.type === "state");
    host.send({type:"sit", name:"Ada"});
    host.send({type:"auto",on:true});
    await host.waitAsync(packet=>packet.type==="state" && !!packet.view.seats[0]?.auto);
    host.send({type:"allowCoach",on:false});
    await host.waitAsync(packet=>packet.type==="state" && packet.view.allowCoach===false && !packet.view.seats[0]?.auto);
    host.send({type:"coach",on:true});
    await host.waitAsync(packet=>packet.type==="error");
    host.send({type:"addBot"});
    host.send({type:"start"});
    const before = await host.waitAsync(packet => packet.type === "state" && !!packet.view.game);
    assert.ok(before.type === "state" && before.view.game);
    assert.deepEqual(before.view.game.deck, []);
    assert.deepEqual(before.view.game.players[1].hole, [-1,-1]);
    const cards = before.view.game.players[0].hole;
    assert.ok(cards.every(card => card >= 0));
    const players = await Promise.all([first,second].map(id => connectAsync(PORT,LEAGUE,id)));
    for (const [index, player] of players.entries()) {
      await player.waitAsync(packet => packet.type === "league");
      player.send({type:"queue",name:"Guest"+index});
    }
    const original = await players[0].waitAsync(packet => packet.type === "league" && !!packet.table);
    assert.ok(original.type === "league" && original.table);
    await stopAsync();
    stopAsync = await startAsync();
    const returned = await connectAsync(PORT,code,first);
    const after = await returned.waitAsync(packet => packet.type === "state");
    assert.ok(after.type === "state" && after.view.game);
    assert.equal(after.view.mySeatId, before.view.mySeatId);
    assert.deepEqual(after.view.game.players[0].hole, cards);
    const winner = await connectAsync(PORT,LEAGUE,first);
    const loser = await connectAsync(PORT,LEAGUE,second);
    const restored = await winner.waitAsync(packet => packet.type === "league" && !!packet.table);
    assert.ok(restored.type === "league" && restored.table);
    assert.equal(restored.table.mySeatId, original.table.mySeatId);
    await loser.waitAsync(packet => packet.type === "league" && !!packet.table);
    loser.send({type:"leave"});
    const result = await winner.waitAsync(packet => packet.type === "league" && !!packet.result);
    assert.ok(result.type === "league");
    assert.equal(result.me?.rating,1016);
    await stopAsync();
    stopAsync = await startAsync();
    const reloaded = await connectAsync(PORT,LEAGUE,first);
    const final = await reloaded.waitAsync(packet => packet.type === "league");
    assert.ok(final.type === "league");
    assert.equal(final.me?.rating,1016);
    assert.equal(final.me?.games,1);
    const guests=await Promise.all(Array.from({length:7},()=>connectAsync(PORT,"QUICK-PLAY")));
    for(const [index,guest] of guests.entries()){
      await guest.waitAsync(packet=>packet.type==="state" && !!packet.view.quick);
      guest.send({type:"sit",name:"Guest"+index});
    }
    const tables=await Promise.all(guests.map(guest=>guest.waitAsync(packet=>packet.type==="state" && !!packet.view.game)));
    const people=tables.map(packet=>packet.type==="state"?packet.view.seats.filter(seat=>seat && !seat.isBot).length:0);
    assert.deepEqual(people.sort(),[1,6,6,6,6,6,6]);
    for(const packet of tables){
      assert.ok(packet.type==="state" && packet.view.game);
      assert.equal(packet.view.hostSeatId,null);
      assert.equal(packet.view.game.players.length,6);
      assert.equal(packet.view.game.deck.length,0);
    }
    guests[0].send({type:"allowCoach",on:false});
    await guests[0].waitAsync(packet=>packet.type==="error");
    for(const guest of guests) guest.socket.close();
    const counts=await totals();
    for(const event of ["visit","match_start","match_end"]){
      assert.equal(counts[event],(baseline[event]??0)+1,event);
    }
  } finally {
    await stopAsync();
  }
});
