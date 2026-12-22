import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile,readdir,mkdtemp,copyFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Pool} from "pg";
import {migrateAsync} from "../src/database/migrate";
import {leagueRepositoryAsync} from "../src/database/league";
import {comparisonsAsync} from "../src/database/playStats";
import {findDuel,leagueMessage,leagueView,newLeague,standings} from "../../lib/room/league";

test("upgrades legacy league transactionally and persists independent matches",async()=>{
  const connectionString=process.env.TEST_DATABASE_URL;
  assert.ok(connectionString && new URL(connectionString).pathname.endsWith("_test"));
  const schema="upgrade_"+randomUUID().replaceAll("-","");
  const pool=new Pool({connectionString,options:"-c search_path="+schema});
  const client=await pool.connect();
  try{
    await client.query("CREATE SCHEMA "+schema);
    await client.query("CREATE TABLE poker_migrations (name text PRIMARY KEY)");
    for(const name of (await readdir("server/sql")).sort().filter(file=>/^00[1-6]_/.test(file))){
      await client.query(await readFile("server/sql/"+name,"utf8"));
      await client.query("INSERT INTO poker_migrations VALUES($1)",[name]);
    }
    const legacy=newLeague();
    const tokens=Array.from({length:5},()=>randomUUID());
    const [first,second,third,fourth,waiting]=tokens;
    for(const [index,token] of tokens.entries()){
      await client.query("INSERT INTO poker_players(id,provider,subject) VALUES($1,'web',$2)",[token,String(index)]);
      leagueMessage(legacy,token,{type:"queue",name:"Guest"+index},1);
    }
    for(const match of legacy.matches.values()) delete match.buyIn;
    leagueMessage(legacy,second,{type:"leave"},2);
    const rival=legacy.users.get(second)!.id;
    leagueMessage(legacy,first,{type:"follow",id:rival,enabled:true},3);
    leagueMessage(legacy,first,{type:"social",action:"request",id:rival},4);
    const saved={users:[...legacy.users],network:[...legacy.network],matches:[...new Set(legacy.matches.values())],
      follows:[...legacy.follows!],results:[...legacy.results]};
    Reflect.deleteProperty(legacy.results.get(rival)!,"opponentId");
    await client.query("INSERT INTO poker_rooms(code,state) VALUES('ranked-v1',$1)",[{...saved,users:null}]);
    await assert.rejects(migrateAsync(client));
    assert.equal((await client.query("SELECT to_regclass('poker_profiles') AS id")).rows[0].id,null);
    assert.equal((await client.query("SELECT count(*) FROM poker_rooms")).rows[0].count,"1");
    await client.query("UPDATE poker_rooms SET state=$1 WHERE code='ranked-v1'",[saved]);
    const previous=await mkdtemp(join(tmpdir(),"pixel-015-"));
    try {
      for(const file of await readdir("server/sql")){
        if(file<"016") await copyFile("server/sql/"+file,join(previous,file));
      }
      await migrateAsync(client,previous);
    } finally { await rm(previous,{recursive:true,force:true}); }
    await client.query("UPDATE poker_players SET private_profile=true WHERE id=$1",[first]);
    const hidden=async()=> (await client.query("SELECT player FROM poker_private_profiles WHERE player=$1",[first])).rowCount;
    assert.equal(await hidden(),1);
    await client.query(await readFile("deploy/backup/rollback-015.sql","utf8"));
    assert.equal(await hidden(),0);
    await migrateAsync(client);
    await migrateAsync(client);
    assert.equal((await client.query("SELECT pixel_id FROM poker_players WHERE id=$1",[second])).rows[0].pixel_id,rival);
    assert.equal(await hidden(),1);
    await client.query("UPDATE poker_players SET private_profile=false WHERE id=$1",[first]);
    assert.equal((await client.query("SELECT count(*) FROM poker_rooms")).rows[0].count,"0");
    const repository=await leagueRepositoryAsync(pool);
    const state=repository.state;
    assert.deepEqual(standings(state).map(row=>[row.id,row.rating]),standings(legacy).map(row=>[row.id,row.rating]));
    assert.equal(state.waiting.has(waiting),false);
    assert.equal(findDuel(state,third),findDuel(state,fourth));
    assert.deepEqual(findDuel(state,third)?.game,JSON.parse(JSON.stringify(findDuel(legacy,third)!.game)));
    assert.deepEqual(leagueView(state,first,0).social?.sent,[rival]);
    assert.equal(leagueView(state,first,0).friends?.[0].id,rival);
    assert.equal(leagueView(state,first,0).result?.delta,16);
    assert.equal(leagueView(state,second,0).result?.opponentId,null);
    assert.equal(leagueView(state,second,0).result?.opponent,"Guest0");
    leagueMessage(state,second,{type:"social",action:"request",id:state.users.get(first)!.id},5);
    const duel=findDuel(state,third)!;
    leagueMessage(state,duel.ids[duel.game.toAct],{type:"act",action:{type:"fold"},hand:duel.game.handNumber,step:duel.game.history.length},6);
    await repository.saveAsync();
    leagueMessage(state,third,{type:"leave"},7);
    await repository.saveAsync();
    await repository.saveAsync();
    const loaded=(await leagueRepositoryAsync(pool)).state;
    assert.equal(leagueView(loaded,first,0).social?.contacts[0].id,rival);
    assert.equal(leagueView(loaded,fourth,0).result?.delta,16);
    assert.equal(leagueView(loaded,fourth,0).result?.chipDelta??null,null);
    assert.equal((await client.query("SELECT FROM poker_chip_log WHERE kind='duel'")).rowCount,0);
    assert.equal(loaded.matches.size,0);
    assert.deepEqual((await client.query("SELECT sum(hands)::int hands,sum(folds)::int folds FROM poker_play_stats WHERE mode='duel'")).rows,[{hands:2,folds:1}]);
    await client.query(`WITH accounts AS (
      INSERT INTO poker_players(id,provider,subject) SELECT gen_random_uuid(),'web','sample'||number FROM generate_series(1,10) number RETURNING id
    ) INSERT INTO poker_play_stats SELECT id,'quick',false,20,10,5,3,2,1,1 FROM accounts`);
    const global=await comparisonsAsync(pool);
    assert.equal(global.length,1);
    assert.equal(global[0].everyone?.hands,200);
    assert.equal(global[0].mine,null);
    assert.equal((await client.query("SELECT count(*) FROM poker_outcomes WHERE duel IS NOT NULL")).rows[0].count,"2");
    await client.query("UPDATE poker_migrations SET checksum='changed' WHERE name='001_runtime.sql'");
    await assert.rejects(migrateAsync(client),/Applied migration changed/);
  }finally{
    await client.query("DROP SCHEMA IF EXISTS "+schema+" CASCADE");
    client.release();
    await pool.end();
  }
});
