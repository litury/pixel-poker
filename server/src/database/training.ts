import {mobilePlatform} from "../../../lib/platform";
import type {Pool,PoolClient} from "pg";
import {createHash} from "node:crypto";
import {avatarCosts,badges,SERIES_LENGTH,type Profile,type Practice,type TrainingHand,scoreHand,newProfile,emptyPractice} from "../../../lib/training";
import {requestSubject} from "../auth";
import {isUuid} from "../uuid";

const integer=(_value:number)=>Number.isInteger(_value) && Math.abs(_value)<=2147483647;
const count=(_value:number)=>integer(_value) && _value>=0;

function valid(_profile:Profile,_series:Practice){
  return _profile && _series && typeof _profile.day==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(_profile.day)
    && Number.isFinite(Date.parse(_profile.day)) && new Date(_profile.day).toISOString().startsWith(_profile.day)
    && [_profile.hands,_profile.wins,_profile.xp,_profile.today,_profile.todayWins,_profile.avatar,
      _series.hands,_series.completed,_series.xp,_series.accurate,_series.decisions].every(count)
    && _profile.hands>0 && _profile.wins<=_profile.hands && _profile.today<=_profile.hands
    && _profile.todayWins<=Math.min(_profile.today,_profile.wins) && _profile.avatar<avatarCosts.length
    && _series.hands<=SERIES_LENGTH && _series.accurate<=_series.decisions
    && integer(_profile.net) && integer(_series.net) && (_series.best===null || integer(_series.best))
    && Array.isArray(_profile.earned) && _profile.earned.length<=badges.length
    && _profile.earned.every(value=>count(value) && value<badges.length)
    && _profile.reviews && typeof _profile.reviews==="object" && !Array.isArray(_profile.reviews)
    && Object.entries(_profile.reviews).every(([street,stats])=>["preflop","flop","turn","river"].includes(street)
      && stats && count(stats.total) && count(stats.missed) && stats.missed<=stats.total);
}

type Event = TrainingHand & {id:string;day:string};
function validEvent(_event:Event){
  return _event && isUuid(_event.id)
    && typeof _event.day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(_event.day) && Number.isFinite(Date.parse(_event.day))
    && new Date(_event.day).toISOString().startsWith(_event.day) && _event.day<=new Date().toISOString().slice(0,10)
    && integer(_event.net) && integer(_event.category) && _event.category>=-1 && _event.category<=8
    && Array.isArray(_event.decisions) && _event.decisions.length<=100 && _event.decisions.every(move=>move && !move.automatic
      && ["preflop","flop","turn","river"].includes(move.street) && ["Best","Good","Questionable","Mistake"].includes(move.grade));
}

async function readAsync(_db:Pool|PoolClient,_player:string):Promise<{profile:Profile;series:Practice}|undefined>{
  const {rows:[row]}=await _db.query(`SELECT to_char(day,'YYYY-MM-DD') AS day,hands,wins,net,xp,today,
    today_wins AS "todayWins",avatar,earned,series_hands,series_net,completed,best,series_xp,accurate,decisions,
    coalesce((SELECT jsonb_object_agg(street,jsonb_build_object('total',total,'missed',missed))
      FROM poker_training_reviews WHERE player=$1),'{}') AS reviews FROM poker_training WHERE player=$1`,[_player]);
  if(!row) return;
  const {series_hands,series_net,completed,best,series_xp,accurate,decisions,...profile}=row;
  return {profile,series:{hands:series_hands,net:series_net,completed,best,xp:series_xp,accurate,decisions}};
}

export function trainingHandler(_pool:Pool){
  return async (request:Request)=>{
    const body=await request.json().catch(()=>null);
    const subject=body && requestSubject(request,body);
    if(!subject) return new Response(null,{status:401});
    const {action,events}=body;
    let {profile,series}=body;
    if(action==="save") return new Response(null,{status:410});
    if(action==="sync"){
      if(!Array.isArray(events) || events.length>20 || !events.every(validEvent) ||
        ((profile!==undefined || series!==undefined) && !valid(profile,series))) return new Response(null,{status:400});
    }else if(action!=="read" && action!=="status") return new Response(null,{status:400});
    const {rows:[account]}=await _pool.query("SELECT player,pixel_id FROM poker_logins JOIN poker_players a ON a.id=player WHERE poker_logins.provider=$1 AND poker_logins.subject=$2",[body.provider,subject]);
    if(action==="status"){
      const mobile=body.provider==="web" && mobilePlatform(request.headers.get("origin")??"");
      const portrait=mobile && account ? (await _pool.query(`SELECT display_name AS name,
        '/api/portrait/' || photo_id AS photo FROM poker_platform_profiles WHERE player=$1`,[account.player])).rows[0] : undefined;
      return Response.json({pixelId:account?.pixel_id,portrait,
      localOwner:createHash("sha256").update("practice:"+body.provider+":"+subject).digest("hex"),
      archiveOwner:account && createHash("sha256").update("archive:"+account.player).digest("hex")});
    }
    if(!account) return new Response(null,{status:403});
    const player=account.player;
    if(action==="read"){
      const saved=await readAsync(_pool,player);
      return saved?Response.json(saved):new Response(null,{status:404});
    }
    const client=await _pool.connect();
    try{
      await client.query("BEGIN");
      const lock=await client.query(`SELECT a.pixel_id FROM poker_players a JOIN poker_logins l ON l.player=a.id
        WHERE a.id=$1 AND l.provider=$2 AND l.subject=$3 FOR UPDATE OF a`,[player,body.provider,subject]);
      if(!lock.rowCount || body.pixelId!==lock.rows[0].pixel_id){
        await client.query("ROLLBACK");
        return new Response(null,{status:409});
      }
      const saved=await readAsync(client,player);
      if(saved && profile && (saved.profile.hands!==profile.hands || saved.profile.net!==profile.net || saved.profile.xp!==profile.xp)){
        const seen=await client.query("SELECT FROM poker_training_receipts WHERE player=$1 AND event=$2",[player,events[0]?.id]);
        if(!seen.rowCount){
          await client.query("ROLLBACK");
          return new Response(null,{status:409});
        }
      }
      series=saved?.series??(profile?series:emptyPractice);
      profile=saved?.profile??profile??newProfile(events[0]?.day);
      for(const event of events as Event[]){
        const receipt=await client.query("INSERT INTO poker_training_receipts VALUES($1,$2) ON CONFLICT DO NOTHING",[player,event.id]);
        if(!receipt.rowCount) continue;
        const previousDay=profile.day;
        const scored=scoreHand(series,profile,event,event.day);
        if(event.day<previousDay){
          scored.after.day=previousDay;
          scored.after.today=profile.today;
          scored.after.todayWins=profile.todayWins;
        }
        profile=scored.after;
        series=scored.practice;
      }
      if(!profile.hands || saved?.profile.hands===profile.hands){
        await client.query("COMMIT");
        return Response.json(saved??null);
      }
      if(!valid(profile,series)){
        await client.query("ROLLBACK");
        return new Response(null,{status:400});
      }
      const result=await client.query(`INSERT INTO poker_training
        (player,day,hands,wins,net,xp,today,today_wins,avatar,earned,series_hands,series_net,completed,best,series_xp,accurate,decisions)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        ON CONFLICT(player) DO UPDATE SET day=$2,hands=$3,wins=$4,net=$5,xp=$6,today=$7,today_wins=$8,
        avatar=$9,earned=$10,series_hands=$11,series_net=$12,completed=$13,best=$14,series_xp=$15,accurate=$16,decisions=$17
        WHERE poker_training.hands<excluded.hands`,[player,profile.day,profile.hands,profile.wins,profile.net,profile.xp,
        profile.today,profile.todayWins,profile.avatar,profile.earned,series.hands,series.net,series.completed,series.best,
        series.xp,series.accurate,series.decisions]);
      if(!result.rowCount){
        await client.query("ROLLBACK");
        return new Response(null,{status:409});
      }
      await client.query("DELETE FROM poker_training_reviews WHERE player=$1",[player]);
      for(const [street,stats] of Object.entries((profile as Profile).reviews)){
        await client.query("INSERT INTO poker_training_reviews(player,street,total,missed) VALUES($1,$2,$3,$4)",[player,street,stats.total,stats.missed]);
      }
      await client.query("COMMIT");
      return Response.json({profile,series});
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  };
}
