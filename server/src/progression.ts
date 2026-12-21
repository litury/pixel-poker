import type {Pool} from "pg";
import type {QuickProgress,QuickStats} from "../../lib/room/progress";
import type {RoomData} from "./rooms/roomView";
import {verifyLogin} from "./auth";
import {handCounts,playStyle,type Counts} from "../../lib/room/playStats";
import {comparisons} from "./database/playStats";
import {chipBoard,wallet} from "./database/chips";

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
    const automatic=!!(seat.usedAuto || seat.forced);
    const session=seat.session??={manual:0,auto:0,hands:0,lastAuto:false};
    session[automatic?"auto":"manual"]+=net;
    session.hands++;
    session.lastAuto=automatic;
    const counts=seat.forced || seat.leaving?undefined:handCounts(game,id);
    const biggestPot=Math.max(0,...(game.results??[]).filter(pot=>pot.winners.includes(id)).map(pot=>pot.amount));
    return [{player,session_id:seat.sessionId,hand:game.handNumber,net,automatic,counts,name:seat.name,startStack:seat.stack,biggestPot}];
  });
}

export type QuickResult=Omit<ReturnType<typeof handResults>[number],"counts"|"name"|"startStack"|"biggestPot"> & {counts?:Counts;name?:string;startStack?:number;biggestPot?:number};

export function progressHandler(pool:Pool,visibilityChanged:()=>void,playerAsync?:(_provider:string,_subject:string)=>Promise<string>,portraitChanged?:(_player:string,_slot:number)=>void){
  return async (request:Request)=>{
    const login=await request.json();
    const subject=verifyLogin(login);
    if(!subject) return new Response(null,{status:401});
    if(login.portrait!==undefined){
      if(login.portrait==="read"){
        const {rows:[choice]}=await pool.query(`SELECT portrait_slot AS slot,portrait_manual AS manual
          FROM poker_players WHERE id=(SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2)`,[login.provider,subject]);
        return Response.json(choice?.slot!=null?choice:null);
      }
      const {slot,manual}=login.portrait??{};
      if(!Number.isInteger(slot) || slot<0 || slot>5 || typeof manual!=="boolean" || !playerAsync) return new Response(null,{status:400});
      const player=await playerAsync(login.provider,subject);
      await pool.query("UPDATE poker_players SET portrait_slot=$2,portrait_manual=$3 WHERE id=$1",[player,slot,manual]);
      portraitChanged?.(player,slot);
      return Response.json({slot,manual});
    }
    if(login.privateProfile!==undefined){
      if(typeof login.privateProfile!=="boolean") return new Response(null,{status:400});
      const saved=await pool.query(`UPDATE poker_players SET private_profile=$3
        WHERE id=(SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2)
        AND (NOT $3 OR premium_until>now())`,[login.provider,subject,login.privateProfile]);
      if(!saved.rowCount) return new Response(null,{status:403});
      visibilityChanged();
      return Response.json({privateProfile:login.privateProfile});
    }
    if(typeof login.publicStyle==="string"){
      if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(login.publicStyle)) return new Response(null,{status:400});
      const {rows:[stats]}=await pool.query<Counts & {mode:"quick"|"duel"}>(`SELECT mode,hands,folds,entries,raises,shows,wins,steals FROM poker_play_stats
        LEFT JOIN poker_profiles p USING(player) LEFT JOIN poker_wallets w USING(player)
        WHERE coalesce(p.id,w.public_id)=$1 AND NOT automatic AND hands>=50
          AND NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=poker_play_stats.player)
        ORDER BY mode LIMIT 1`,[login.publicStyle]);
      return Response.json({style:stats && playStyle(stats,stats.mode),stats});
    }
    const account=await pool.query(`SELECT l.player,p.name,r.rating,r.games,a.premium_until>now() AS premium,a.private_profile
      FROM poker_logins l LEFT JOIN poker_profiles p ON p.player=l.player
      JOIN poker_players a ON a.id=l.player
      LEFT JOIN poker_ratings r ON r.profile=p.id WHERE l.provider=$1 AND l.subject=$2`,[login.provider,subject]);
    const profile=account.rows[0];
    if(login.comparison) return Response.json(await comparisons(pool,profile?.player));
    const summary={rating:profile?.rating??1000,name:profile?.name??null,games:profile?.games??0,
      ...(profile?.premium?{premium:true,privateProfile:profile.private_profile}:{})};
    if(login.summaryOnly) return Response.json(summary);
    if(!progressEnabled) return Response.json(Array.isArray(login.chipBoard)?{disabled:true}:summary);
    if(Array.isArray(login.chipBoard)){
      const ids=login.chipBoard.slice(0,150).filter((id:unknown)=>typeof id==="string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
      return Response.json(await chipBoard(pool,profile?.player,ids,login.weekly===true));
    }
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
    return Response.json({...summary,...progress,wallet:await wallet(pool,profile?.player)});
  };
}
