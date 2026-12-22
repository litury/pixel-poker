import type {Pool} from "pg";
import {isUuid} from "./uuid";
import type {QuickProgress,QuickStats} from "../../lib/room/progress";
import type {RoomData} from "./rooms/roomView";
import {requestSubject} from "./auth";
import {handCounts,playStyle,type Counts} from "../../lib/room/playStats";
import {comparisonsAsync} from "./database/playStats";
import {chipBoardAsync,walletAsync} from "./database/chips";

export const progressEnabled=process.env.QUICK_PROGRESS!=="false";

export function handResults(_room:RoomData){
  const game=_room.game;
  if(!progressEnabled || !game?.handOver) return [];
  return Object.entries(_room.tokens).flatMap(([player,id])=>{
    const seat=_room.seats.find(entry=>entry?.seatId===id);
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

export function progressHandler(_pool:Pool,_visibilityChanged:()=>void,_playerAsync?:(_provider:string,_subject:string)=>Promise<string>,_portraitChanged?:(_player:string,_slot:number)=>void){
  return async (request:Request)=>{
    const login=await request.json();
    const subject=requestSubject(request,login);
    if(!subject) return new Response(null,{status:401});
    if(login.feedback!==undefined){
      const {kind,target}=login.feedback??{};
      const report=kind==="name" || kind==="conduct";
      if(!_playerAsync || (report ? !isUuid(target)
        : target!==undefined || !["sound","display","connection","coach"].includes(kind))) return new Response(null,{status:400});
      const author=await _playerAsync(login.provider,subject);
      const {rows:[recipient]}=report ? await _pool.query("SELECT id AS player FROM poker_players WHERE pixel_id=$1",[target]) : {rows:[]};
      if(report && (!recipient || recipient.player===author)) return new Response(null,{status:400});
      const inserted=await _pool.query("INSERT INTO poker_feedback(author,target,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [author,recipient?.player,kind]);
      return Response.json({accepted:!!inserted.rowCount},{status:inserted.rowCount?201:429});
    }
    if(login.portrait!==undefined){
      if(login.portrait==="read"){
        const {rows:[choice]}=await _pool.query(`SELECT portrait_slot AS slot,portrait_manual AS manual
          FROM poker_players WHERE id=(SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2)`,[login.provider,subject]);
        return Response.json(choice?.slot!=null?choice:null);
      }
      const {slot,manual}=login.portrait??{};
      if(!Number.isInteger(slot) || slot<0 || slot>5 || typeof manual!=="boolean" || !_playerAsync) return new Response(null,{status:400});
      const player=await _playerAsync(login.provider,subject);
      await _pool.query("UPDATE poker_players SET portrait_slot=$2,portrait_manual=$3 WHERE id=$1",[player,slot,manual]);
      _portraitChanged?.(player,slot);
      return Response.json({slot,manual});
    }
    if(login.privateProfile!==undefined){
      if(typeof login.privateProfile!=="boolean") return new Response(null,{status:400});
      if (!_playerAsync) return new Response(null, {status:403});
      const player = await _playerAsync(login.provider,subject);
      const updated=await _pool.query(`UPDATE poker_players SET private_profile=$2
        WHERE id=$1 AND (NOT $2 OR private_profile OR premium_until>now())`,[player,login.privateProfile]);
      if(!updated.rowCount) return new Response(null,{status:403});
      _visibilityChanged();
      return Response.json({privateProfile:login.privateProfile});
    }
    if(typeof login.publicStyle==="string"){
      if(!isUuid(login.publicStyle)) return new Response(null,{status:400});
      const {rows:[stats]}=await _pool.query<Counts & {mode:"quick"|"duel"}>(`SELECT mode,hands,folds,entries,raises,shows,wins,steals FROM poker_play_stats
        JOIN poker_players a ON a.id=poker_play_stats.player LEFT JOIN poker_wallets w USING(player)
        WHERE (a.pixel_id=$1 OR w.public_id=$1) AND NOT automatic AND hands>=50
          AND NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=poker_play_stats.player)
        ORDER BY mode LIMIT 1`,[login.publicStyle]);
      return Response.json({style:stats && playStyle(stats,stats.mode),stats});
    }
    const account=await _pool.query(`SELECT l.player,p.name,r.rating,r.games,a.private_profile,a.premium_until>now() AS premium
      FROM poker_logins l LEFT JOIN poker_profiles p ON p.player=l.player
      JOIN poker_players a ON a.id=l.player
      LEFT JOIN poker_ratings r ON r.profile=p.id WHERE l.provider=$1 AND l.subject=$2`,[login.provider,subject]);
    const profile=account.rows[0];
    if(login.comparison) return Response.json(await comparisonsAsync(_pool,profile?.player));
    const summary={rating:profile?.rating??1000,name:profile?.name??null,games:profile?.games??0,
      ...(profile?.premium ? {premium:true} : {}),...(profile?.private_profile ? {privateProfile:true} : {})};
    if(login.summaryOnly) return Response.json(summary);
    if(!progressEnabled) return Response.json(Array.isArray(login.chipBoard)?{disabled:true}:summary);
    if(Array.isArray(login.chipBoard)){
      const ids=login.chipBoard.slice(0,150).filter(isUuid);
      return Response.json(await chipBoardAsync(_pool,profile?.player,ids,login.weekly===true));
    }
    const {rows}=await _pool.query<QuickStats & {automatic:boolean}>(`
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
    return Response.json({...summary,...progress,wallet:await walletAsync(_pool,profile?.player)});
  };
}
