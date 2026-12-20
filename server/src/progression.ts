import type {Pool} from "pg";
import type {QuickProgress,QuickStats} from "../../lib/room/progress";
import type {RoomData} from "./rooms/roomView";
import {verifyLogin} from "./auth";
import {handCounts,playStyle,type Counts} from "../../lib/room/playStats";
import {comparisons} from "./database/playStats";

export const progressEnabled=process.env.QUICK_PROGRESS!=="false";

export function handResults(room:RoomData){
  const game=room.game;
  if(!progressEnabled || !game?.handOver) return [];
  return Object.entries(room.tokens).flatMap(([player,id])=>{
    const seat=room.seats.find(entry=>entry?.seatId===id);
    const participant=game.players.find(entry=>entry.id===id);
    if(!seat || !participant || seat.isBot) return [];
    seat.sessionId??=crypto.randomUUID();
    const net=participant.stack-seat.stack;
    const automatic=!!seat.usedAuto;
    const session=seat.session??={manual:0,auto:0,hands:0,lastAuto:false};
    session[automatic?"auto":"manual"]+=net;
    session.hands++;
    session.lastAuto=automatic;
    const counts=seat.forced || seat.leaving?undefined:handCounts(game,id);
    return [{player,session_id:seat.sessionId,hand:game.handNumber,net,automatic,counts}];
  });
}

export type QuickResult=Omit<ReturnType<typeof handResults>[number],"counts"> & {counts?:Counts};

export function progressHandler(pool:Pool){
  return async (request:Request)=>{
    const login=await request.json();
    const subject=verifyLogin(login);
    if(!subject) return new Response(null,{status:401});
    if(typeof login.publicStyle==="string"){
      if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(login.publicStyle)) return new Response(null,{status:400});
      const {rows:[stats]}=await pool.query<Counts>(`SELECT hands,entries,raises FROM poker_play_stats
        JOIN poker_profiles USING(player) WHERE id=$1 AND NOT hidden AND mode='duel' AND NOT automatic AND hands>=50`,[login.publicStyle]);
      return Response.json({style:stats && playStyle(stats,"duel")});
    }
    const account=await pool.query(`SELECT l.player,p.name,r.rating,r.games
      FROM poker_logins l LEFT JOIN poker_profiles p ON p.player=l.player
      LEFT JOIN poker_ratings r ON r.profile=p.id WHERE l.provider=$1 AND l.subject=$2`,[login.provider,subject]);
    const profile=account.rows[0];
    if(login.comparison) return Response.json(await comparisons(pool,profile?.player));
    const summary={rating:profile?.rating??1000,name:profile?.name??null,games:profile?.games??0};
    if(!progressEnabled || login.summaryOnly) return Response.json(summary);
    const {rows}=await pool.query<QuickStats & {automatic:boolean}>(`
      WITH entries AS (
        SELECT automatic,session_id,hand,played_at,net FROM poker_quick_results
        WHERE player=$1
      ), sessions AS (
        SELECT automatic,session_id,max(played_at) AS recent,count(*)::int AS hands,sum(net)::int AS net,
          sum(net) FILTER (WHERE played_at >= date_trunc('day',now(),'UTC')) AS today,
          sum(net) FILTER (WHERE played_at >= date_trunc('day',now(),'UTC') - interval '6 days') AS week
        FROM entries
        GROUP BY automatic,session_id
      ), running AS (
        SELECT *,row_number() OVER (PARTITION BY automatic ORDER BY recent DESC,session_id DESC) AS position
        FROM sessions
      )
      SELECT automatic,sum(hands)::int AS hands,sum(net)::int AS net,
        coalesce(sum(today),0)::int AS today,coalesce(sum(week),0)::int AS week,max(net) AS best,
        max(net) FILTER (WHERE position=1) AS last,max(hands) FILTER (WHERE position=1) AS "lastHands",
        ARRAY(SELECT net FROM entries WHERE entries.automatic=running.automatic
          ORDER BY played_at DESC,hand DESC LIMIT 20) AS trend
      FROM running GROUP BY automatic`,[profile?.player]);
    const empty={hands:0,net:0,today:0,week:0,best:null,last:0,lastHands:0,trend:[]};
    const progress:QuickProgress={manual:empty,auto:empty};
    for(const {automatic,...stats} of rows){
      let total=stats.net;
      const trend=[total];
      for(const delta of stats.trend){
        total-=delta;
        trend.push(total);
      }
      progress[automatic?"auto":"manual"]={...stats,trend:trend.reverse()};
    }
    return Response.json({...summary,...progress});
  };
}
