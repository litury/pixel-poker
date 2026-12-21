import {migrate} from "./migrate";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {progressHandler,type QuickResult} from "../progression";
import {leagueRepository} from "./league";
import {trainingHandler} from "./training";
import {saveCounts} from "./playStats";
import {settleChips} from "./chips";
import {plusHandler} from "../api/plus";
import {INITIAL_CHIPS} from "../../../lib/room/progress";
import {LEAGUE} from "../../../lib/room/league";

export async function connectAsync(_url: string, _onFailure: (error: Error) => void,notifyVisibility?:()=>void,notifyPortrait?:(_player:string,_slot:number)=>void) {
  const pool = new Pool({ connectionString: _url, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  pool.on("error", _onFailure);
  const lock = await pool.connect();
  lock.on("error", _onFailure);
  try {
    const result = await lock.query("SELECT pg_try_advisory_lock(91350211) AS acquired");
    if (!result.rows[0].acquired) throw new Error("База уже обслуживается другим игровым сервером");
    await migrate(lock);
  } catch (error) {
    lock.release(true);
    await pool.end();
    throw error;
  }
  let visibilityRevision=0;
  function visibilityChanged(){
    visibilityRevision++;
    notifyVisibility?.();
  }
  async function playerAsync(_provider: string, _subject: string): Promise<string> {
    const keys = [_provider, _subject];
    const lookup="SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2";
    const existing=await pool.query(lookup,keys);
    if(existing.rowCount) return existing.rows[0].player;
    await pool.query(`WITH created AS (
      INSERT INTO poker_players(provider,subject,id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id
    ) INSERT INTO poker_logins SELECT $1,$2,id FROM created ON CONFLICT DO NOTHING`,[...keys,randomUUID()]);
    return (await pool.query(lookup,keys)).rows[0].player;
  }
  return {
    loadLeagueAsync:()=>leagueRepository(pool),
    progress:progressHandler(pool,visibilityChanged,playerAsync,notifyPortrait),
    plus:plusHandler(pool,_url,visibilityChanged),
    get visibilityRevision(){return visibilityRevision;},
    async privateProfiles(){
      const {rows}=await pool.query<{player:string;premium_until:Date}>("SELECT * FROM poker_private_profiles");
      return new Map(rows.map(row=>[row.player,row.premium_until.getTime()]));
    },
    async balanceAsync(player:string){
      const {rows:[row]}=await pool.query("SELECT balance FROM poker_wallets WHERE player=$1",[player]);
      return row?Number(row.balance):INITIAL_CHIPS;
    },
    training:trainingHandler(pool),
    async dailyAsync(day:string,player:string,choice?:number){
      if(choice!==undefined){
        await pool.query("INSERT INTO poker_daily_answers VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[day,player,choice]);
      }
      const {rows}=await pool.query(`SELECT choice,count(*)::int AS votes,bool_or(player=$2) AS mine
        FROM poker_daily_answers WHERE day=$1 GROUP BY choice`,[day,player]);
      const mine=rows.find(row=>row.mine);
      if(!mine) return {};
      return {choice:mine.choice,total:rows.reduce((sum,row)=>sum+row.votes,0),same:mine.votes};
    },
    async countAsync(platform:string,event:string,hits=1,elapsed?:number){
      await pool.query(`INSERT INTO poker_counters(platform,event,hits,timed,total_ms) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT(day,platform,event) DO UPDATE SET hits=poker_counters.hits+excluded.hits,
        timed=poker_counters.timed+excluded.timed,total_ms=poker_counters.total_ms+excluded.total_ms`,
        [platform,event,hits,Number(elapsed!==undefined),elapsed??0]);
    },
    async metricAsync(visitor:string,event:string,elapsed?:number){
      await pool.query(`INSERT INTO poker_metrics(visitor,event,timed,total_ms) VALUES ($1,$2,$3,$4)
        ON CONFLICT(visitor,day,event) DO UPDATE SET hits=poker_metrics.hits+1,
        timed=poker_metrics.timed+excluded.timed,total_ms=poker_metrics.total_ms+excluded.total_ms`,
        [visitor,event,Number(elapsed!==undefined),elapsed??0]);
    },
    async healthAsync() {
      await pool.query("SELECT 1");
    },
    playerAsync,
    async linkAsync(provider:string,subject:string,player:string){
      const result=await pool.query("INSERT INTO poker_logins VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[provider,subject,player]);
      return result.rowCount===1;
    },
    async activeAsync(): Promise<string[]> {
      const result = await pool.query(`SELECT code FROM poker_rooms WHERE deadline IS NOT NULL
        UNION ALL SELECT $1::text WHERE EXISTS (SELECT FROM poker_duels WHERE ended_at IS NULL)`,[LEAGUE]);
      return result.rows.map(row => row.code);
    },
    async loadAsync<State>(_code: string): Promise<State | undefined> {
      const result = await pool.query("SELECT state FROM poker_rooms WHERE code=$1", [_code]);
      return result.rows[0]?.state;
    },
    async saveAsync(_code: string, _state: unknown, _deadline: number | null,results:QuickResult[]=[]) {
      const saveRoom=`INSERT INTO poker_rooms(code,state,deadline) VALUES($1,$2,$3)
        ON CONFLICT(code) DO UPDATE SET state=excluded.state,deadline=excluded.deadline,updated_at=now()`;
      const values=[_code,JSON.stringify(_state),_deadline];
      if(!results.length){
        await pool.query(saveRoom,values);
        return [];
      }
      const client=await pool.connect();
      try{
        await client.query("BEGIN");
        const updates=[];
        for(const result of results){
          const {session_id,hand,player,net,automatic,counts}=result;
          const recorded=await client.query(`INSERT INTO poker_quick_results(session_id,hand,player,net,automatic)
            VALUES($1,$2,$3,$4,$5) ON CONFLICT(session_id,hand) DO NOTHING`,[session_id,hand,player,net,automatic]);
          if(!recorded.rowCount) continue;
          if(counts) await saveCounts(client,"quick",{player,automatic,counts});
          updates.push({player,...await settleChips(client,result)});
        }
        await client.query(saveRoom,values);
        await client.query("COMMIT");
        return updates;
      }catch(error){
        await client.query("ROLLBACK");
        throw error;
      }finally{client.release();}
    },
    async closeAsync() {
      lock.release(true);
      await pool.end();
    },
  };
}

export type Database = Awaited<ReturnType<typeof connectAsync>>;
