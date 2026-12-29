import {migrateAsync} from "./migrate";
import {accountLink} from "../auth/link";
import {platformSessionAsync} from "../auth/session";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {progressHandler,type QuickResult} from "../progression";
import {leagueRepositoryAsync} from "./league";
import {trainingHandler} from "./training";
import {saveCountsAsync} from "./playStats";
import {reserveAsync,restoreStakesAsync,settleChipsAsync} from "./chips";
import {deepTable,INITIAL_CHIPS} from "../../../lib/room/progress";
import {LEAGUE} from "../../../lib/room/league";
import {START_STACK,type TableProfile} from "../../../lib/room/protocol";
import {isUuid} from "../uuid";

export async function connectAsync(_url: string, _onFailure: (error: Error) => void,_notifyVisibility?:()=>void) {
  const pool = new Pool({ connectionString: _url, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  pool.on("error", _error => console.warn(JSON.stringify({ event: "idle_database_connection_lost", error: _error.name })));
  const lock = await pool.connect();
  lock.on("error", _onFailure);
  try {
    const result = await lock.query("SELECT pg_try_advisory_lock(91350211) AS acquired");
    if (!result.rows[0].acquired) throw new Error("База уже обслуживается другим игровым сервером");
    await migrateAsync(lock);
    if(process.env.PUBLIC_PROFILES!=="true") {
      await lock.query("UPDATE poker_platform_profiles SET display_name=NULL,photo_id=NULL,photo=NULL WHERE display_name IS NOT NULL OR photo IS NOT NULL");
    }
    await restoreStakesAsync(pool);
    await lock.query("SELECT poker_erase_pending()");
  } catch (error) {
    lock.release(true);
    await pool.end();
    throw error;
  }
  const cleanupAsync=async()=>{
    await pool.query("DELETE FROM poker_sessions WHERE expires<=now()");
    await pool.query("DELETE FROM poker_pairings WHERE expires<=now()");
    await pool.query("DELETE FROM poker_feedback WHERE resolved_at < now()-interval '30 days'");
  };
  const cleanup=()=>void cleanupAsync().catch(()=>console.warn("Database cleanup failed"));
  const maintenance=setInterval(cleanup,3600000);
  maintenance.unref();
  cleanup();
  let visibilityRevision=0;
  function visibilityChanged(){
    visibilityRevision++;
    _notifyVisibility?.();
  }
  const lookup="SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2";
  async function lookupAsync(_provider:string,_subject:string):Promise<string|undefined>{
    return (await pool.query(lookup,[_provider,_subject])).rows[0]?.player;
  }
  async function playerAsync(_provider: string, _subject: string): Promise<string> {
    const existing=await lookupAsync(_provider,_subject);
    if(existing) return existing;
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const keys=[_provider,_subject];
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))",keys);
      const current=(await client.query(lookup,keys)).rows[0]?.player;
      const player=current??randomUUID();
      if(!current){
        await client.query(`WITH created AS (
          INSERT INTO poker_players(provider,subject,id) VALUES($1,$2,$3) RETURNING id
        ) INSERT INTO poker_logins(provider,subject,player) SELECT $1,$2,id FROM created`,[...keys,player]);
      }
      await client.query("COMMIT");
      return player;
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  }
  return {
    reserveAsync:(_player:string,_room:string,_amount:number)=>reserveAsync(pool,_player,_room,_amount),
    async releaseAsync(_player:string,_room:string){
      await pool.query("DELETE FROM poker_stakes WHERE player=$1 AND room=$2",[_player,_room]);
    },
    async clearWaitingAsync(_room:string,_players:string[]){
      await pool.query("DELETE FROM poker_stakes WHERE room=$1 AND NOT(player=ANY($2::uuid[]))",[_room,_players]);
    },
    loadLeagueAsync:()=>leagueRepositoryAsync(pool),
    progress:progressHandler(pool,playerAsync),
    get visibilityRevision(){return visibilityRevision;},
    async linkedProfileAsync(_player:string,_provider:string,_subject:string){
      const {rows:[account]}=await pool.query<{alias:string;share:boolean}>(`SELECT poker_alias(character_no) AS alias,
        disclosure.revoked_at IS NULL AND disclosure.version='1' AS share FROM poker_players player
        JOIN poker_logins login ON login.player=player.id
        LEFT JOIN poker_disclosure disclosure ON disclosure.login=login.id
        WHERE player.id=$1 AND login.provider=$2 AND login.subject=$3 AND player.erase_requested_at IS NULL`,[_player,_provider,_subject]);
      if(!account) return;
      return {alias:account.alias,share:process.env.PUBLIC_PROFILES==="true" && !!account.share};
    },
    async saveGuestPlatformAsync(_player:string,_subject:string,_platform:string){
      const result=await pool.query(`UPDATE poker_players SET guest_platform=$3
        WHERE id=$1 AND guest_platform IS DISTINCT FROM $3
        AND EXISTS(SELECT FROM poker_logins WHERE player=$1 AND provider='web' AND subject=$2)`,
        [_player,_subject,_platform]);
      if(result.rowCount) visibilityChanged();
    },
    async saveIdentityAsync(_player:string,_provider:string,_subject:string,_name?:string,_photo?:Buffer){
      const saved=await pool.query(`INSERT INTO poker_platform_profiles AS previous(player,login,display_name,photo_id,photo)
        SELECT player,id,CASE WHEN allowed THEN $4 END,CASE WHEN allowed THEN $5::uuid END,CASE WHEN allowed THEN $6::bytea END
        FROM (SELECT player,id,EXISTS(SELECT FROM poker_disclosure WHERE login=id AND revoked_at IS NULL AND version='1') AS allowed
          FROM poker_logins WHERE player=$1 AND provider=$2 AND subject=$3 FOR UPDATE) authorized
        ON CONFLICT(player) DO UPDATE SET login=excluded.login,display_name=excluded.display_name,
          photo_id=excluded.photo_id,photo=excluded.photo
        WHERE (previous.login,previous.display_name,previous.photo) IS DISTINCT FROM
          (excluded.login,excluded.display_name,excluded.photo)`,
        [_player,_provider,_subject,_name,_photo ? randomUUID() : null,_photo]);
      const reset=await pool.query(`UPDATE poker_players SET guest_platform=NULL WHERE id=$1
        AND guest_platform IS NOT NULL AND EXISTS(
          SELECT FROM poker_logins WHERE player=$1 AND provider=$2 AND subject=$3)`,[_player,_provider,_subject]);
      if(saved.rowCount || reset.rowCount) visibilityChanged();
    },
    async photoAsync(_id:string):Promise<Buffer|undefined>{
      if(!isUuid(_id)) return;
      if(process.env.PUBLIC_PROFILES!=="true") return;
      return (await pool.query("SELECT photo FROM poker_platform_profiles JOIN poker_disclosure USING(login) WHERE photo_id=$1 AND revoked_at IS NULL AND version='1'",[_id])).rows[0]?.photo;
    },
    async rankedProfilesAsync(){
      const {rows}=await pool.query<{pixel_id:string;profile:TableProfile}>(`SELECT pixel_id,profile
        FROM poker_public_identity JOIN poker_profiles USING(player)`);
      return new Map(rows.map(row=>[row.pixel_id,row.profile]));
    },
    async aliasAsync(_player:string):Promise<string|undefined>{
      return (await pool.query("SELECT poker_alias(character_no) AS alias FROM poker_players WHERE id=$1",[_player])).rows[0]?.alias;
    },
    async privateProfilesAsync(){
      const {rows}=await pool.query<{player:string}>("SELECT player FROM poker_private_profiles");
      return new Set(rows.map(row=>row.player));
    },
    async balanceAsync(_player:string){
      const {rows:[row]}=await pool.query("SELECT balance FROM poker_wallets WHERE player=$1",[_player]);
      return row?Number(row.balance):INITIAL_CHIPS;
    },
    training:trainingHandler(pool,playerAsync),
    async dailyAsync(_day:string,_player:string,_choice?:number){
      if(_choice!==undefined){
        await pool.query("INSERT INTO poker_daily_answers VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[_day,_player,_choice]);
      }
      const {rows}=await pool.query(`SELECT choice,count(*)::int AS votes,bool_or(player=$2) AS mine
        FROM poker_daily_answers WHERE day=$1 GROUP BY choice`,[_day,_player]);
      const mine=rows.find(row=>row.mine);
      if(!mine) return {};
      const total=rows.reduce((sum,row)=>sum+row.votes,0);
      return total>=10 ? {choice:mine.choice,total,same:mine.votes} : {choice:mine.choice};
    },
    async countAsync(_platform:string,_event:string,_hits=1,_elapsed?:number){
      await pool.query(`INSERT INTO poker_counters(platform,event,hits,timed,total_ms) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT(day,platform,event) DO UPDATE SET hits=poker_counters.hits+excluded.hits,
        timed=poker_counters.timed+excluded.timed,total_ms=poker_counters.total_ms+excluded.total_ms`,
        [_platform,_event,_hits,Number(_elapsed!==undefined),_elapsed??0]);
    },
    async healthAsync() {
      await pool.query("SELECT 1");
    },
    playerAsync,
    lookupAsync,
    sessionAsync:(_request:Request)=>platformSessionAsync(pool,_request),
    accounts:(_busy:Parameters<typeof accountLink>[2],_disconnect:Parameters<typeof accountLink>[3])=>
      accountLink(pool,playerAsync,_busy,(_login,_session)=>{
        visibilityChanged();
        _disconnect(_login,_session);
      }),
    async pixelIdAsync(_player:string):Promise<string>{
      return (await pool.query("SELECT pixel_id FROM poker_players WHERE id=$1",[_player])).rows[0].pixel_id;
    },
    async activeAsync(): Promise<string[]> {
      const result = await pool.query(`SELECT code FROM poker_rooms WHERE deadline IS NOT NULL OR (code LIKE 'quick:%' AND state->'tokens'<>'{}'::jsonb)
        UNION ALL SELECT $1::text WHERE EXISTS (SELECT FROM poker_duels WHERE ended_at IS NULL)`,[LEAGUE]);
      return result.rows.map(row => row.code);
    },
    async loadAsync<State>(_code: string): Promise<State | undefined> {
      const result = await pool.query("SELECT state FROM poker_rooms WHERE code=$1", [_code]);
      return result.rows[0]?.state;
    },
    async saveAsync(_code: string, _state: unknown, _deadline: number | null,_results:QuickResult[]=[]) {
      const saveRoom=`INSERT INTO poker_rooms(code,state,deadline) VALUES($1,$2,$3)
        ON CONFLICT(code) DO UPDATE SET state=excluded.state,deadline=excluded.deadline,updated_at=now()`;
      const values=[_code,JSON.stringify(_state),_deadline];
      if(!_results.length){
        await pool.query(saveRoom,values);
        return [];
      }
      const client=await pool.connect();
      try{
        await client.query("BEGIN");
        const updates=[];
        for(const result of _results){
          const {session_id,hand,player,net,automatic,counts}=result;
          const recorded=await client.query(`INSERT INTO poker_quick_results(session_id,hand,player,net,automatic)
            VALUES($1,$2,$3,$4,$5) ON CONFLICT(session_id,hand) DO NOTHING`,[session_id,hand,player,net,automatic]);
          if(!recorded.rowCount) continue;
          if(counts) await saveCountsAsync(client,"quick",{player,automatic,counts});
          const wallet=await settleChipsAsync(client,result);
          updates.push({player,...wallet});
          if(result.startStack!=null){
            const buyIn=_code.startsWith("quick:deep:")?deepTable.stack:START_STACK;
            const stack=result.startStack+net;
            await client.query("UPDATE poker_stakes SET amount=$3 WHERE player=$1 AND room=$2",
              [player,_code,stack || (wallet.balance>=buyIn?buyIn:0)]);
          }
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
      clearInterval(maintenance);
      lock.release(true);
      await pool.end();
    },
  };
}

export type Database = Awaited<ReturnType<typeof connectAsync>>;
