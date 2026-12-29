import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHmac,randomUUID } from "node:crypto";
import pg from "pg";
import { makeRoomCode } from "../../lib/room/protocol";
import {gameVersion,protocolVersion} from "../../lib/version";
import { LEAGUE } from "../../lib/room/league";
import { connectAsync } from "./client";
import {connectAsync as connectDatabase} from "../src/database";
import {verifyLogin} from "../src/auth";
import {platformSessionAsync} from "../src/auth/session";
import {requestSubject} from "../src/auth";
import {characterIndex} from "../../lib/room/character";

const PORT = 18791;
const DATABASE = process.env.TEST_DATABASE_URL;

async function startAsync(progress=true,drainSeconds=0,sharing=false) {
  const child = spawn("bun", ["--no-env-file","server/src/index.ts"], {
    env: {...process.env, PUBLIC_PROFILES:String(sharing), DRAIN_SECONDS:String(drainSeconds), DATABASE_URL:DATABASE, API_PORT:String(PORT), API_HOST:"127.0.0.1",POKER_REVIEW_KEY:"",
      TELEGRAM_BOT_TOKEN:"tg-test",VK_APP_ID:"123",VK_APP_SECRET:"vk-test",APP_ORIGINS:"http://127.0.0.1:" + PORT, ALLOW_GUESTS:"true",QUICK_PROGRESS:String(progress)},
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

test("Pixel ID сохраняется между платформами, повторной синхронизацией и перезапуском",async()=>{
  assert.ok(DATABASE && new URL(DATABASE).pathname.endsWith("_test"));
  let stop=await startAsync();
  const timestamp=Math.floor(Date.now()/1000);
  const params=new URLSearchParams({auth_date:String(timestamp),user:JSON.stringify({id:timestamp,first_name:"Test",last_name:"Player"})});
  const secret=createHmac("sha256","WebAppData").update("tg-test").digest();
  params.set("hash",createHmac("sha256",secret).update([...params].map(pair=>pair.join("=")).join("\n")).digest("hex"));
  const fields="vk_app_id=123&vk_ts="+timestamp+"&vk_user_id="+timestamp;
  const telegram={provider:"telegram",proof:params.toString()};
  const vk={provider:"vk",proof:fields+"&sign="+createHmac("sha256","vk-test").update(fields).digest("base64url")};
  const web:{provider:string;proof:string}={provider:"web",proof:randomUUID()};
  const post=(login:typeof web,action:string,body:object={},path="account/link",cookie="")=>fetch("http://127.0.0.1:"+PORT+"/api/"+path,{
    method:"POST",headers:{"Content-Type":"application/json",cookie},body:JSON.stringify({...login,action,...body})
  });
  try{
    const list=async(login:typeof web)=>(await post(login,"list")).json();
    const {pixelId}=await list(web);
    const originalAlias=(await list(web)).alias;
    assert.ok(originalAlias);
    assert.equal((await post(web,"publish",{id:pixelId,version:"1",consent:true})).status,403);
    assert.equal((await post(web,"erase",{id:randomUUID()})).status,409);
    assert.equal((await post(web,"reroll",{id:pixelId})).status,204);
    assert.notEqual((await list(web)).alias,originalAlias);
    assert.notEqual(characterIndex((await list(web)).alias),characterIndex(originalAlias));
    const disposable={provider:"web",proof:randomUUID()};
    const disposableId=(await list(disposable)).pixelId;
    assert.equal((await post(disposable,"erase",{id:disposableId})).status,204);
    assert.equal((await post(disposable,"",{room:"ABCDE"},"ticket")).status,403);
    for(const device of [telegram,vk]){
      const {code}=await (await post(web,"issue")).json();
      const request=await post(device,"redeem",{code});
      assert.equal(request.status,202);
      const {id}=await request.json();
      assert.notEqual((await list(device)).pixelId,pixelId);
      assert.equal((await list(web)).pending.id,id);
      if(device===telegram){
        await stop();
        stop=await startAsync();
        assert.notEqual((await list(disposable)).pixelId,disposableId);
      }
      assert.equal((await post(web,"approve",{id})).status,204);
      assert.equal((await list(device)).pixelId,pixelId);
    }
    const account=await list(web);
    assert.equal(account.logins.length,3);
    const events=Array.from({length:10},()=>({id:randomUUID(),net:3,day:new Date().toISOString().slice(0,10),category:0,decisions:[]}));
    const sync=async(login:typeof web)=>(await post(login,"sync",{events,pixelId},"training")).json();
    const [first,second]=await Promise.all([sync(telegram),sync(vk)]);
    assert.deepEqual(first,second);
    assert.equal(first.profile.hands,10);
    assert.equal(first.series.completed,1);
    assert.equal(first.profile.xp,150);
    const {code}=await (await post({provider:"web",proof:randomUUID()},"issue")).json();
    assert.equal((await post(web,"redeem",{code})).status,409);
    const target=account.logins.find((login:{provider:string})=>login.provider==="vk");
    const ticket=await (await post(vk,"",{room:"ABCDE"},"ticket")).json();
    assert.ok(ticket.ticket);
    assert.equal((await post(web,"revoke",{id:target.id})).status,204);
    assert.notEqual((await list(vk)).pixelId,pixelId);
    assert.equal((await list(telegram)).pixelId,pixelId);
    assert.equal((await post(vk,"sync",{events,pixelId},"training")).status,409);
    const session=await post(telegram,"list");
    const cookie=session.headers.get("set-cookie")!.split(";")[0];
    assert.ok(cookie.startsWith("pixel_telegram="));
    const active=(await session.json()).sessions.find((entry:{current:boolean})=>entry.current);
    assert.ok(active);
    assert.equal((await post(telegram,"expire",{id:active.id},"account/link",cookie)).status,404);
    assert.equal((await post(vk,"expire",{id:active.id})).status,404);
    const another=await post(telegram,"list");
    const extraCookie=another.headers.get("set-cookie")!.split(";")[0];
    const extra=(await another.json()).sessions.find((entry:{current:boolean})=>entry.current);
    const connected=await connectAsync(PORT,"ABCDE",telegram.proof,"telegram",extraCookie);
    await connected.waitAsync(packet=>packet.type==="state");
    const closed=once(connected.socket,"close",{signal:AbortSignal.timeout(5000)});
    assert.equal((await post(web,"expire",{id:extra.id})).status,204);
    assert.equal((await closed)[0],4001);
    assert.equal((await post(web,"expire",{id:extra.id})).status,404);
    const saved=process.env.TELEGRAM_BOT_TOKEN;
    const sessionPool=new pg.Pool({connectionString:DATABASE});
    const clock=Date.now;
    try {
      const currentProfile=async()=> (await sessionPool.query("SELECT profile FROM poker_public_identity WHERE pixel_id=$1",[pixelId])).rows[0].profile;
      const alias=(await currentProfile()).displayName;
      assert.ok(alias && alias!=="Test Player");
      assert.deepEqual(await currentProfile(),{platform:"telegram",displayName:alias});
      const guest=await connectAsync(PORT,"ABCDE",web.proof);
      await guest.waitAsync(packet=>packet.type==="state");
      try {
        for(let attempt=0;attempt<30 && (await currentProfile()).platform!=="web";attempt++){
          await new Promise(resolve=>setTimeout(resolve,30));
        }
        assert.deepEqual(await currentProfile(),{platform:"web",displayName:alias});
      } finally {guest.socket.close();}
      const endpoint="http://127.0.0.1:"+PORT+"/api/training";
      const invalid=await fetch(endpoint,{method:"OPTIONS",headers:{origin:"https://app.pixelpoker.localhost.example.org"}});
      assert.equal(invalid.status,403);
      for(const [platform,origin] of [["android","https://app.pixelpoker.localhost"],["ios","capacitor://app.pixelpoker.localhost"]]){
        const preflight=await fetch(endpoint,{method:"OPTIONS",headers:{origin,"access-control-request-method":"POST"}});
        assert.equal(preflight.status,204);
        assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
        const status=await fetch(endpoint,{method:"POST",headers:{origin,"content-type":"application/json"},
          body:JSON.stringify({...web,action:"status"})});
        assert.equal(status.headers.get("access-control-allow-origin"),origin);
        const account=await status.json();
        assert.equal(account.pixelId,pixelId);
        assert.equal(account.alias,alias);
        assert.equal(account.portrait,undefined);
        const mobile=await connectAsync(PORT,"ABCDE",web.proof,"web","",origin);
        try{
          await mobile.waitAsync(packet=>packet.type==="state");
          for(let attempt=0;attempt<30 && (await currentProfile()).platform!==platform;attempt++){
            await new Promise(resolve=>setTimeout(resolve,30));
          }
          assert.deepEqual(await currentProfile(),{platform,displayName:alias});
        }finally{mobile.socket.close();}
      }
      process.env.TELEGRAM_BOT_TOKEN="tg-test";
      Date.now=()=>clock()+3700000;
      const login={provider:"telegram" as const,proof:telegram.proof};
      const request=()=>new Request("http://localhost/api/progress",{method:"POST",headers:{cookie},body:JSON.stringify(login)});
      assert.equal(verifyLogin(login),undefined);
      const continued=request();
      await platformSessionAsync(sessionPool,continued);
      assert.equal(requestSubject(continued,login),String(timestamp));
      await sessionPool.query("UPDATE poker_sessions SET expires=now()-interval '1 minute' WHERE subject=$1 AND provider='telegram'",[String(timestamp)]);
      const expired=request();
      await platformSessionAsync(sessionPool,expired);
      assert.equal(requestSubject(expired,login),undefined);
    } finally {
      Date.now=clock;
      await sessionPool.end();
      if(saved===undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN=saved;
    }
    await stop();
    stop=await startAsync();
    assert.equal((await (await post(telegram,"list",{},"account/link",cookie)).json()).pixelId,pixelId);
    assert.deepEqual(await sync(web),first);
    assert.equal((await post(telegram,"publish",{id:pixelId,version:"1",consent:true})).status,403);
    await stop();
    stop=await startAsync(true,0,true);
    assert.equal((await post(telegram,"publish",{id:pixelId})).status,403);
    assert.equal((await post(telegram,"publish",{id:pixelId,version:"1",consent:true})).status,204);
    assert.equal((await list(telegram)).shared,true);
    const shared=await connectAsync(PORT,"ABCDE",telegram.proof,"telegram");
    try {
      await shared.waitAsync(packet=>packet.type==="state");
      shared.send({type:"sit",name:"Override"});
      const state=await shared.waitAsync(packet=>packet.type==="state" && !!packet.view.mySeatId);
      assert.ok(state.type==="state");
      assert.equal(state.view.seats[0]?.profile?.displayName,"Test Player");
      assert.notEqual(state.view.seats[0]?.name,"Test Player");
      assert.equal((await post(web,"withdraw",{id:pixelId})).status,204);
      assert.equal((await list(telegram)).shared,false);
    } finally { shared.socket.close(); }
  }finally{await stop();}
});

test("клиент VK и веб-гость играют за одним столом с закрытыми картами",async()=>{
  assert.ok(DATABASE && new URL(DATABASE).pathname.endsWith("_test"));
  const stop=await startAsync();
  const room=makeRoomCode();
  const fields="vk_app_id=123&vk_ts="+Math.floor(Date.now()/1000)+"&vk_user_id=42";
  const proof=fields+"&sign="+createHmac("sha256","vk-test").update(fields).digest("base64url");
  const players:Awaited<ReturnType<typeof connectAsync>>[]=[];
  try{
    for(const provider of ["web","vk"] as const){
      const client=await connectAsync(PORT,room,provider==="vk"?proof:randomUUID(),provider);
      players.push(client);
      await client.waitAsync(message=>message.type==="state");
      client.send({type:"sit",name:provider});
      await client.waitAsync(message=>message.type==="state" && !!message.view.mySeatId);
    }
    players[0].send({avatar:2,type:"portrait",provider:"vk",photo:"https://example.org/fake.jpg"});
    await players[0].waitAsync(message=>message.type==="error");
    const spectator=await connectAsync(PORT,room,randomUUID());
    try {
      const updated=await spectator.waitAsync(message=>message.type==="state");
      assert.ok(updated.type==="state");
      assert.equal(updated.view.seats[0]?.profile?.platform,"web");
      assert.notEqual(updated.view.seats[0]?.name,"web");
      assert.equal(updated.view.seats[0]?.name,updated.view.seats[0]?.profile?.displayName);
      assert.equal(updated.view.seats[1]?.profile?.platform,"vk");
    } finally { spectator.socket.close(); }
    players[0].send({type:"start"});
    for(const [index,client] of players.entries()){
      const packet=await client.waitAsync(message=>message.type==="state" && !!message.view.game);
      assert.ok(packet.type==="state" && packet.view.game);
      assert.deepEqual(packet.view.seats.filter(Boolean).map(seat=>seat?.profile?.platform),["web","vk"]);
      assert.deepEqual(packet.view.game.players[1-index].hole,[-1,-1]);
      assert.ok(packet.view.game.players[index].hole.every(card=>card>=0));
    }
  }finally{
    for(const player of players) player.socket.close();
    await stop();
  }
});

test("при обновлении сервер принимает последний ход, но не начинает новую раздачу", {timeout:15000},async()=>{
  assert.ok(DATABASE && new URL(DATABASE).pathname.endsWith("_test"));
  const stop=await startAsync(true,6);
  const code=makeRoomCode();
  const proofs=[randomUUID(),randomUUID()];
  const players:Awaited<ReturnType<typeof connectAsync>>[]=[];
  let stopping:Promise<void>|undefined;
  try{
    for(const name of ["North","South"]){
      const client=await connectAsync(PORT,code,proofs[players.length]);
      players.push(client);
      await client.waitAsync(message=>message.type==="state");
      client.send({type:"sit",name});
      await client.waitAsync(message=>message.type==="state" && !!message.view.mySeatId);
    }
    players[0].send({type:"start"});
    const packet=await players[0].waitAsync(message=>message.type==="state" && !!message.view.game);
    assert.ok(packet.type==="state" && packet.view.game);
    const game=packet.view.game;
    const actor=players[game.players[game.toAct].id===packet.view.mySeatId?0:1];
    stopping=stop();
    for(let attempt=0;attempt<30;attempt++){
      if((await (await fetch("http://127.0.0.1:"+PORT+"/health")).json()).draining) break;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    actor.send({type:"start"});
    await actor.waitAsync(message=>message.type==="error" && message.message.includes("Обновляем"));
    const other=actor===players[0]?1:0;
    const closed=once(players[other].socket,"close");
    players[other].socket.close();
    await closed;
    players[other]=await connectAsync(PORT,code,proofs[other]);
    await players[other].waitAsync(message=>message.type==="state" && !!message.view.mySeatId);
    actor.send({type:"act",hand:game.handNumber,step:game.history.length,action:{type:"fold"}});
    await actor.waitAsync(message=>message.type==="state" && !!message.view.game?.handOver);
  }finally{
    for(const player of players) player.socket.close();
    await (stopping??stop());
  }
});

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
    assert.equal((await post("progress","bad",{})).status,401);
    assert.equal((await (await post("progress",first,{net:900})).json()).manual.hands,0);
    const vote=await (await post("daily",first,{day,choice:1})).json();
    assert.equal(vote.choice,1);
    const {code:linkCode}=await (await post("account/link",first,{action:"issue"})).json();
    const device=randomUUID();
    const redeem={action:"redeem",code:linkCode};
    await post("daily",device,{});
    const requested=await post("account/link",device,redeem);
    assert.equal(requested.status,202);
    const {id}=await requested.json();
    assert.equal((await post("account/link",device,{action:"approve",id})).status,409);
    assert.equal((await post("account/link",first,{action:"approve",id})).status,204);
    assert.equal((await post("account/link",first,{action:"approve",id})).status,410);
    assert.equal((await post("progress",first,{portrait:{slot:2,manual:true}})).status,400);
    assert.equal((await post("account/link",randomUUID(),redeem)).status,410);
    const profile={day:"2026-01-03",hands:2,wins:1,net:6,xp:15,today:2,todayWins:1,avatar:0,
      earned:[0],reviews:{flop:{total:2,missed:1}}};
    const series={hands:2,net:6,completed:0,best:null,xp:15,accurate:1,decisions:2};
    const {pixelId}=await (await post("training",first,{action:"status"})).json();
    const save={action:"sync",profile,series,events:[],pixelId};
    assert.equal((await post("training","bad",save)).status,401);
    assert.equal((await post("training",second,{action:"read"})).status,403);
    assert.equal((await post("training",first,{...save,profile:{...profile,wins:3}})).status,400);
    assert.equal((await post("training",first,{...save,action:"save"})).status,410);
    assert.equal((await post("training",first,{...save,pixelId:undefined})).status,409);
    assert.equal((await post("training",first,save)).status,200);
    assert.equal((await post("training",device,save)).status,200);
    assert.equal((await post("training",device,{...save,profile:{...profile,hands:3}})).status,409);
    assert.deepEqual(await (await post("daily",device,{day,choice:0})).json(),vote);
    await stopAsync();
    const database=await connectDatabase(DATABASE,error=>{throw error;});
    try{
      const player=await database.playerAsync("web",verifyLogin({provider:"web",proof:first})!);
      const record={player,session_id:randomUUID(),hand:1,net:30,automatic:false,biggestPot:65,
        counts:{hands:1,folds:0,entries:1,raises:1,shows:0,wins:0,steals:1}};
      const key="quick:test:"+randomUUID();
      await database.saveAsync(key,{hand:1},null,[record]);
      await database.saveAsync(key,{hand:1},null,[record]);
      await database.saveAsync(key,{hand:2},null,[{...record,hand:2,net:-10}]);
      await database.saveAsync(key,{hand:3},null,[{...record,hand:3,net:70,automatic:true}]);
      await assert.rejects(database.saveAsync(key,{hand:4},null,[{...record,player:randomUUID(),hand:4}]));
      assert.deepEqual(await database.loadAsync(key),{hand:3});
      await database.saveAsync(key,{hand:5},null,[{...record,session_id:randomUUID(),hand:5,net:-8}]);
      const another=await database.playerAsync("web",randomUUID());
      const sample={...record,session_id:randomUUID(),player:another,automatic:true};
      const saveHand=(hand:number,net:number)=>database.saveAsync(key,{hand},null,[{...sample,hand,net}]);
      for(let hand=1;hand<=9;hand++) await saveHand(hand,-200);
      assert.deepEqual(await saveHand(10,-163),[{player:another,balance:200,bonus:163}]);
      assert.deepEqual(await saveHand(11,-200),[{player:another,balance:200,bonus:200}]);
      assert.deepEqual(await saveHand(12,-200),[{player:another,balance:0,bonus:0}]);
      assert.ok(await database.reserveAsync(another,key,200));
      const client=new pg.Client({connectionString:DATABASE});
      await client.connect();
      try{
        await client.query("UPDATE poker_wallets SET bonus_day=bonus_day-1 WHERE player=$1",[another]);
        await client.query("UPDATE poker_chip_log SET created_at=created_at-interval '1 day' WHERE player=$1",[another]);
      }finally{await client.end();}
      assert.equal(await database.reserveAsync(another,key,200),undefined);
      assert.ok(await database.reserveAsync(another,LEAGUE,500));
      assert.deepEqual(await saveHand(13,-1),[{player:another,balance:299,bonus:100}]);
      assert.deepEqual(await saveHand(13,-1),[]);
      assert.deepEqual(await saveHand(14,0),[{player:another,balance:299,bonus:0}]);
      await database.releaseAsync(another,key);
    }finally{await database.closeAsync();}
    stopAsync=await startAsync(false);
    assert.deepEqual(await (await post("training",device,{action:"read"})).json(),{profile,series});
    assert.deepEqual(await (await post("progress",first,{})).json(),{rating:1000,games:0,name:null});
    await stopAsync();
    stopAsync=await startAsync();
    const results=await (await post("progress",device,{})).json();
    const comparisons=await (await post("progress",device,{comparison:true})).json();
    assert.equal(comparisons.find((row:{automatic:boolean})=>row.automatic).mine.hands,1);
    assert.equal(comparisons.find((row:{automatic:boolean})=>!row.automatic).mine.hands,3);
    assert.ok(comparisons.every((row:{everyone:unknown})=>row.everyone===null));
    assert.deepEqual(results.manual,{hands:3,net:12,today:12,week:12,best:20,last:-8,lastHands:1,trend:[0,30,20,12]});
    assert.equal(results.auto.net,70);
    assert.equal(results.wallet.balance,2082);
    assert.equal(results.wallet.peak,2090);
    assert.equal(results.wallet.biggestPot,65);
    const weekly=await (await post("progress",first,{chipBoard:[],weekly:true})).json();
    assert.equal(weekly.mine.profit,82);
    assert.equal(results.wallet.today,82);
    assert.equal(results.wallet.played,82);
    assert.deepEqual(results.wallet.entries.map((entry:{amount:number})=>entry.amount),[-8,70,-10,30,2000]);
    const board=await (await post("progress",device,{chipBoard:[]})).json();
    assert.equal(board.mine.profit,82);
    assert.equal(board.mine.balance,2082);
    const report=async()=> (await post("progress",device,{publicStyle:board.mine.id})).json();
    assert.deepEqual(await report(),{});
    const statsClient=new pg.Client({connectionString:DATABASE});
    await statsClient.connect();
    try{
      const legacySession=randomUUID();
      await statsClient.query(`INSERT INTO poker_quick_results(session_id,hand,player,net,automatic,played_at)
        SELECT $1,1,player,900,false,created_at-interval '1 millisecond' FROM poker_chip_log
        WHERE kind='start' AND player=(SELECT id FROM poker_players WHERE pixel_id=$2)`,[legacySession,board.mine.id]);
      assert.equal((await (await post("progress",first,{chipBoard:[],weekly:true})).json()).mine.profit,82);
      await statsClient.query("DELETE FROM poker_quick_results WHERE session_id=$1",[legacySession]);
      await statsClient.query(`UPDATE poker_play_stats SET hands=50 WHERE NOT automatic AND player=
        (SELECT id FROM poker_players WHERE pixel_id=$1)`,[board.mine.id]);
      assert.equal((await report()).stats.hands,50);
      const hidden=board.mine.id;
      assert.equal((await post("progress",device,{privateProfile:"false"})).status,400);
      await statsClient.query(`INSERT INTO poker_profiles(id,player,name,hidden)
        SELECT $1,player,name,true FROM poker_wallets JOIN poker_players ON poker_players.id=player WHERE pixel_id=$2`,[hidden,board.mine.id]);
      try{
        const visible=await (await post("progress",second,{chipBoard:[hidden]})).json();
        assert.equal(visible.balances[hidden],2082);
        assert.equal((await (await post("progress",second,{publicStyle:hidden})).json()).stats.hands,50);
        assert.equal((await post("progress",device,{privateProfile:true})).status,400);
        assert.equal((await (await post("progress",device,{chipBoard:[]})).json()).mine.balance,2082);
        assert.equal((await (await post("progress",second,{chipBoard:[hidden]})).json()).balances[hidden],2082);
      }finally{await statsClient.query("DELETE FROM poker_profiles WHERE id=$1",[hidden]);}
    }finally{await statsClient.end();}
    assert.equal((await (await post("progress",second,{})).json()).manual.net,0);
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
    const api="http://127.0.0.1:"+PORT+"/api";
    const policy=await (await fetch(api+"/version")).json();
    assert.equal(policy.latest,gameVersion);
    assert.equal(policy.protocol,protocolVersion);
    const rejected=await fetch(api+"/ticket",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({provider:"web",proof:randomUUID(),room:code,protocol:protocolVersion+1,version:gameVersion})});
    assert.equal(rejected.status,409);
    assert.equal((await rejected.json()).error,"incompatible_client");
    assert.equal((await counter({platform:"web",event:"visit",visitor})).status,400);
    assert.equal((await counter({platform:"server",event:"match_end"})).status,400);
    assert.equal((await counter({platform:"web",event:"match_end"})).status,400);
    assert.equal((await counter({platform:"web",event:"first_action",elapsed:1234})).status,400);
    assert.equal((await counter({platform:"web",event:"visit"})).status,204);
    assert.equal((await metric({visitor,event:"visit"})).status,404);
    const host = await connectAsync(PORT, code, first);
    await host.waitAsync(packet => packet.type === "state");
    host.send({type:"sit", name:"Ada"});
    await host.waitAsync(packet=>packet.type==="state" && packet.view.seats[0]?.profile?.platform==="web");
    host.send({type:"auto",on:true});
    await host.waitAsync(packet=>packet.type==="state" && !!packet.view.seats[0]?.auto);
    host.send({type:"allowAuto",on:false});
    await host.waitAsync(packet=>packet.type==="error");
    host.send({type:"coach",on:false});
    await host.waitAsync(packet=>packet.type==="state" && !packet.view.seats[0]?.coached);
    host.send({type:"coach",on:true});
    await host.waitAsync(packet=>packet.type==="state" && !!packet.view.seats[0]?.coached);
    host.send({type:"auto",on:true});
    await host.waitAsync(packet=>packet.type==="state" && !!packet.view.seats[0]?.auto);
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
    assert.equal(original.table.seats.filter(seat=>seat?.profile?.platform==="web").length,2);
    assert.equal(original.table.game?.bb,5);
    assert.equal((await (await post("progress",device,{})).json()).wallet.reserved,500);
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
    const paid=(await (await post("progress",device,{})).json()).wallet;
    assert.equal(paid.reserved,0);
    assert.equal(paid.balance,2082+result.result!.chipDelta!);
    assert.equal(paid.entries[0].kind,"duel");
    assert.equal(paid.balance+(await (await post("progress",second,{})).json()).wallet.balance,4082);
    assert.equal((await post("progress",first,{feedback:{kind:"conduct",target:result.me!.id}})).status,400);
    assert.equal((await post("progress",first,{feedback:{kind:"invalid"}})).status,400);
    assert.equal((await post("progress",second,{feedback:{kind:"conduct",target:result.me!.id}})).status,201);
    assert.equal((await post("progress",second,{feedback:{kind:"sound"}})).status,429);
    assert.equal((await post("progress",first,{privateProfile:true})).status,400);
    const subscription=new pg.Pool({connectionString:DATABASE});
    try {
      await subscription.query("UPDATE poker_players SET premium_until=NULL WHERE pixel_id=$1",[result.me!.id]);
    } finally { await subscription.end(); }
    await loser.waitAsync(packet=>packet.type==="league" && packet.top.some(entry=>entry.id===result.me!.id));
    await stopAsync();
    stopAsync = await startAsync();
    const reloaded = await connectAsync(PORT,LEAGUE,first);
    const final = await reloaded.waitAsync(packet => packet.type === "league");
    assert.ok(final.type === "league");
    assert.equal(final.me?.rating,1016);
    assert.equal(final.profiles?.[result.me!.id]?.platform,"web");
    assert.equal(final.me?.games,1);
    assert.notEqual(final.me?.name,"Guest0");
    assert.deepEqual(await (await post("progress",device,{summaryOnly:true})).json(),{rating:1016,games:1,name:final.me?.name});
    const denied=await connectAsync(PORT,"QUICK-DEEP",first);
    await denied.waitAsync(packet=>packet.type==="state");
    denied.send({type:"sit",name:"Guest"});
    await denied.waitAsync(packet=>packet.type==="error" && packet.message.includes("2500"));
    denied.socket.terminate();
    const deepProof=randomUUID();
    await post("daily",deepProof,{day,choice:1});
    const deepClient=new pg.Client({connectionString:DATABASE});
    await deepClient.connect();
    try{
      await deepClient.query(`WITH wallet AS (
        INSERT INTO poker_wallets(player,name,balance,peak)
        SELECT player,'Deep',2500,2500 FROM poker_logins WHERE provider='web' AND subject=$1 RETURNING player
      ) INSERT INTO poker_chip_log(player,kind,amount)
        SELECT player,kind,amount FROM wallet CROSS JOIN (VALUES ('start',1000),('carry',1500)) entries(kind,amount)`,
        [verifyLogin({provider:"web",proof:deepProof})]);
    }finally{await deepClient.end();}
    const deep=await connectAsync(PORT,"QUICK-DEEP",deepProof);
    await deep.waitAsync(packet=>packet.type==="state");
    deep.send({type:"sit",name:"Deep"});
    const dealt=await deep.waitAsync(packet=>packet.type==="state" && !!packet.view.game);
    assert.ok(dealt.type==="state" && dealt.view.game);
    assert.equal(dealt.view.game.bb,5);
    assert.equal(dealt.view.game.sb,2);
    assert.ok(dealt.view.game.players.every(player=>player.stack+player.totalCommitted===500));
    deep.socket.terminate();
    const resumed=await connectAsync(PORT,"QUICK-PLAY",deepProof);
    const same=await resumed.waitAsync(packet=>packet.type==="state");
    assert.ok(same.type==="state" && same.view.game);
    assert.equal(same.view.mySeatId,dealt.view.mySeatId);
    assert.equal(same.view.game.bb,5);
    resumed.socket.terminate();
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
    guests[0].send({type:"allowAuto",on:false});
    await guests[0].waitAsync(packet=>packet.type==="error");
    const active=tables.findIndex(packet=>packet.type==="state" && packet.view.game &&
      packet.view.seats.every(seat=>seat && !seat.isBot) && packet.view.game.players[packet.view.game.toAct].id===packet.view.mySeatId);
    assert.ok(active>=0);
    const actor=guests[active];
    actor.send({type:"leave",afterHand:true});
    const pending=await actor.waitAsync(packet=>packet.type==="state" && packet.view.seats.some(seat=>seat?.leaving));
    assert.ok(pending.type==="state" && pending.view.game);
    assert.equal(pending.view.game.players[pending.view.game.toAct].id,pending.view.mySeatId);
    actor.send({type:"leave",afterHand:false});
    await actor.waitAsync(packet=>packet.type==="state" && !!packet.view.game?.players.find(player=>player.id===pending.view.mySeatId)?.folded);
    for(const guest of guests) guest.socket.close();
    const counts=await totals();
    for(const event of ["visit","match_start","match_end"]){
      assert.equal(counts[event],(baseline[event]??0)+1,event);
    }
  } finally {
    await stopAsync();
  }
});
