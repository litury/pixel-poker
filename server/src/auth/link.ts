import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { currentSession, requestSubject } from "./index";
import {isUuid} from "../uuid";

type Login = { id:string; player:string; provider:string; subject:string };
const digest = (_code:string) => createHash("sha256").update(_code).digest("hex");
const empty = (_status:number) => new Response(null,{status:_status});

async function disposableAsync(_client:PoolClient,_player:string) {
  const {rows} = await _client.query(`SELECT id FROM poker_players WHERE id=$1
    AND premium_until IS NULL
    AND (SELECT count(*) FROM poker_logins WHERE player=$1)=1
    AND NOT EXISTS (SELECT FROM poker_profiles WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_wallets WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_stakes WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_training WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_play_stats WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_quick_results WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_daily_answers WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_demo_orders WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_review_usage WHERE player=$1)
    AND NOT EXISTS (SELECT FROM poker_rooms WHERE state->'tokens' ? ($1::uuid)::text)`,[_player]);
  return !!rows.length;
}

export function accountLink(_pool:Pool, _playerAsync:(_provider:string,_subject:string)=>Promise<string>,
  _busy:(_player:string)=>boolean, _disconnect:(_login:Login,_session?:string)=>void) {
  return async (_request:Request) => {
    const data=await _request.json();
    const subject=requestSubject(_request,data);
    if(!subject) return empty(401);
    const {provider,action,code,id}=data;
    if(!["list","issue","redeem","approve","cancel","revoke","expire"].includes(action)) return empty(400);
    if(action==="redeem" && (typeof code!=="string" || !/^[a-f0-9]{20}$/.test(code))) return empty(400);
    if(["approve","revoke","expire"].includes(action) && !isUuid(id)) return empty(400);
    const player=await _playerAsync(provider,subject);
    const client=await _pool.connect();
    let disconnected:Login|undefined;
    let expired:string|undefined;
    try {
      await client.query("BEGIN");
      if(action!=="list") {
        await client.query("SELECT pg_advisory_xact_lock(91350212)");
        await client.query("DELETE FROM poker_pairings WHERE expires<=now()");
      }
      const {rows:[self]}=await client.query<Login>("SELECT * FROM poker_logins WHERE provider=$1 AND subject=$2 AND player=$3",[provider,subject,player]);
      async function changeAsync(_owner:Login) {
        const owner=_owner;
        if(action==="list"){
          const {rows:logins}=await client.query(`SELECT id,provider,linked_at AS "linkedAt",id=$2 AS current
            FROM poker_logins WHERE player=$1 ORDER BY linked_at,id`,[player,owner.id]);
          const {rows:[pending]}=await client.query(`SELECT candidate AS id,l.provider,expires FROM poker_pairings
            LEFT JOIN poker_logins l ON l.id=candidate WHERE issuer=$1 AND expires>now()`,[owner.id]);
          const {rows:[target]}=await client.query("SELECT expires FROM poker_pairings WHERE candidate=$1 AND expires>now()",[owner.id]);
          const {rows:[account]}=await client.query("SELECT pixel_id FROM poker_players WHERE id=$1",[player]);
          const {rows:sessions}=await client.query(`SELECT s.id,s.provider,s.expires,s.token_hash=$2 AS current
            FROM poker_sessions s JOIN poker_logins l USING(provider,subject)
            WHERE l.player=$1 AND s.expires>now() ORDER BY s.expires DESC`,[player,currentSession(_request)]);
          return Response.json({pixelId:account.pixel_id,logins,sessions,pending,waiting:!!target});
        }
        if(action==="expire"){
          const result=await client.query(`DELETE FROM poker_sessions s USING poker_logins l
            WHERE s.provider=l.provider AND s.subject=l.subject AND l.player=$1 AND s.id=$2
            AND s.token_hash<>$3 RETURNING l.id,l.provider,l.subject,l.player,s.token_hash`,[player,id,currentSession(_request)]);
          disconnected=result.rows[0];
          expired=result.rows[0]?.token_hash;
          return empty(result.rowCount ? 204 : 404);
        }
        if(action==="cancel"){
          await client.query("DELETE FROM poker_pairings WHERE issuer=$1 OR candidate=$1",[owner.id]);
          return empty(204);
        }
        if(action==="issue"){
          const next=randomBytes(10).toString("hex");
          await client.query("DELETE FROM poker_pairings WHERE issuer=$1 OR candidate=$1",[owner.id]);
          await client.query("INSERT INTO poker_pairings(issuer,digest) VALUES($1,$2)",[owner.id,digest(next)]);
          return Response.json({code:next});
        }
        if(action==="redeem"){
          const {rows:[pair]}=await client.query(`SELECT issuer,l.player FROM poker_pairings JOIN poker_logins l ON l.id=issuer
            WHERE digest=$1 AND candidate IS NULL AND expires>now()`,[digest(code)]);
          if(!pair) return empty(410);
          if(pair.player===player || _busy(player) || !await disposableAsync(client,player)) return empty(409);
          await client.query("DELETE FROM poker_pairings WHERE issuer=$1 OR candidate=$1",[owner.id]);
          await client.query("UPDATE poker_pairings SET candidate=$1 WHERE issuer=$2",[owner.id,pair.issuer]);
          return Response.json({id:owner.id}, {status:202});
        }
        const {rows:[other]}=await client.query<Login>("SELECT * FROM poker_logins WHERE id=$1 FOR UPDATE",[id]);
        if(!other || other.id===owner.id) return empty(409);
        if(action==="approve"){
          const pair=await client.query("DELETE FROM poker_pairings WHERE issuer=$1 AND candidate=$2 AND expires>now()",[owner.id,other.id]);
          if(!pair.rowCount) return empty(410);
          await client.query("SELECT id FROM poker_players WHERE id=$1 FOR UPDATE",[other.player]);
          if(other.player===player || _busy(other.player) || !await disposableAsync(client,other.player)) return empty(409);
          await client.query("UPDATE poker_logins SET player=$1,linked_at=now() WHERE id=$2",[player,other.id]);
          await client.query("DELETE FROM poker_players WHERE id=$1",[other.player]);
        }else{
          if(other.player!==player) return empty(403);
          await client.query("DELETE FROM poker_logins WHERE id=$1",[other.id]);
        }
        if(action==="revoke") await client.query("DELETE FROM poker_sessions WHERE provider=$1 AND subject=$2",[other.provider,other.subject]);
        disconnected=other;
        return empty(204);
      }
      const response=self ? await changeAsync(self) : empty(409);
      await client.query(response.ok?"COMMIT":"ROLLBACK");
      if(disconnected) _disconnect(disconnected,expired);
      return response;
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  };
}
