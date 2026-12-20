import type {Pool} from "pg";
import {avatarCosts,badges,SERIES_LENGTH,type Profile,type Practice} from "../../../lib/training";
import {verifyLogin} from "../auth";

const integer=(value:number)=>Number.isInteger(value) && Math.abs(value)<=2147483647;
const count=(value:number)=>integer(value) && value>=0;

function valid(profile:Profile,series:Practice){
  return profile && series && typeof profile.day==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(profile.day)
    && Number.isFinite(Date.parse(profile.day)) && new Date(profile.day).toISOString().startsWith(profile.day)
    && [profile.hands,profile.wins,profile.xp,profile.today,profile.todayWins,profile.avatar,
      series.hands,series.completed,series.xp,series.accurate,series.decisions].every(count)
    && profile.hands>0 && profile.wins<=profile.hands && profile.today<=profile.hands
    && profile.todayWins<=Math.min(profile.today,profile.wins) && profile.avatar<avatarCosts.length
    && series.hands<=SERIES_LENGTH && series.accurate<=series.decisions
    && integer(profile.net) && integer(series.net) && (series.best===null || integer(series.best))
    && Array.isArray(profile.earned) && profile.earned.length<=badges.length
    && profile.earned.every(value=>count(value) && value<badges.length)
    && profile.reviews && typeof profile.reviews==="object" && !Array.isArray(profile.reviews)
    && Object.entries(profile.reviews).every(([street,stats])=>["preflop","flop","turn","river"].includes(street)
      && stats && count(stats.total) && count(stats.missed) && stats.missed<=stats.total);
}

export function trainingHandler(pool:Pool){
  return async (request:Request)=>{
    const body=await request.json().catch(()=>null);
    const subject=body && verifyLogin(body);
    if(!subject) return new Response(null,{status:401});
    const {profile,series,action}=body;
    if(action!=="read" && (action!=="save" || !valid(profile,series))) return new Response(null,{status:400});
    const {rows:[account]}=await pool.query("SELECT player FROM poker_logins WHERE provider=$1 AND subject=$2",[body.provider,subject]);
    if(!account) return new Response(null,{status:403});
    const player=account.player;
    if(action==="read"){
      const {rows:[row]}=await pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day,hands,wins,net,xp,today,
        today_wins AS "todayWins",avatar,earned,series_hands,series_net,completed,best,series_xp,accurate,decisions,
        coalesce((SELECT jsonb_object_agg(street,jsonb_build_object('total',total,'missed',missed))
          FROM poker_training_reviews WHERE player=$1),'{}') AS reviews FROM poker_training WHERE player=$1`,[player]);
      if(!row) return new Response(null,{status:404});
      const {series_hands,series_net,completed,best,series_xp,accurate,decisions,...saved}=row;
      return Response.json({profile:saved,series:{hands:series_hands,net:series_net,completed,best,xp:series_xp,accurate,decisions}});
    }
    const client=await pool.connect();
    try{
      await client.query("BEGIN");
      const result=await client.query(`INSERT INTO poker_training
        (player,day,hands,wins,net,xp,today,today_wins,avatar,earned,series_hands,series_net,completed,best,series_xp,accurate,decisions)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        ON CONFLICT(player) DO UPDATE SET day=$2,hands=$3,wins=$4,net=$5,xp=$6,today=$7,today_wins=$8,
        avatar=$9,earned=$10,series_hands=$11,series_net=$12,completed=$13,best=$14,series_xp=$15,accurate=$16,decisions=$17
        WHERE poker_training.hands<excluded.hands`,[player,profile.day,profile.hands,profile.wins,profile.net,profile.xp,
        profile.today,profile.todayWins,profile.avatar,profile.earned,series.hands,series.net,series.completed,series.best,
        series.xp,series.accurate,series.decisions]);
      if(result.rowCount){
        await client.query("DELETE FROM poker_training_reviews WHERE player=$1",[player]);
        for(const [street,stats] of Object.entries((profile as Profile).reviews)){
          await client.query("INSERT INTO poker_training_reviews(player,street,total,missed) VALUES($1,$2,$3,$4)",[player,street,stats.total,stats.missed]);
        }
      }
      await client.query("COMMIT");
      return new Response(null,{status:result.rowCount?204:409});
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  };
}
