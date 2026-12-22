import type {Pool,PoolClient} from "pg";
import {newLeague,type Duel,type LeagueState,type Outcome,type Rank} from "../../../lib/room/league";
import type {Network} from "../../../lib/room/social";
import {handCounts} from "../../../lib/room/playStats";
import {saveCountsAsync,type Sample} from "./playStats";
import {settleChipsAsync} from "./chips";

type LinkKind="contacts"|"pending"|"blocked"|"follows";
const links:LinkKind[]=["contacts","pending","blocked","follows"];

async function loadAsync(_pool:Pool){
  const state=newLeague();
  const profiles=await _pool.query<Rank & {player:string;form:number[]}>(`
    SELECT p.id,p.player,p.name,p.form,r.games,r.wins,r.rating,s.month,s.points
    FROM poker_profiles p JOIN poker_ratings r ON r.profile=p.id
    LEFT JOIN LATERAL (SELECT month,points FROM poker_seasons WHERE profile=p.id ORDER BY month DESC LIMIT 1) s ON true`);
  for(const {player,form,month,points,...rank} of profiles.rows){
    state.users.set(player,{...rank,month:month??undefined,points:points??undefined});
    state.network.set(rank.id,{form,recent:[],contacts:[],blocked:[],pending:[]});
  }
  const relations=await _pool.query<{owner:string;target:string;kind:LinkKind}>("SELECT * FROM poker_relations ORDER BY position");
  state.follows=new Map();
  for(const {owner,target,kind} of relations.rows){
    if(kind==="follows"){
      const list=state.follows.get(owner)??[];
      list.push(target);
      state.follows.set(owner,list);
    }else state.network.get(owner)![kind].push(target);
  }
  const meetings=await _pool.query("SELECT owner,opponent AS id,wins,losses,ties FROM poker_meetings ORDER BY position");
  for(const {owner,...meeting} of meetings.rows) state.network.get(owner)!.recent.push(meeting as Network["recent"][number]);
  const outcomes=await _pool.query<Outcome & {profile:string}>(`
    SELECT profile,opponent AS "opponentId",opponent_name AS opponent,friendly,reason,score,delta,chip_delta AS "chipDelta",stacks,review
    FROM poker_outcomes WHERE current_result`);
  for(const {profile,stacks,review,...result} of outcomes.rows){
    state.results.set(profile,{...result,stacks:stacks??undefined,review:review??undefined});
  }
  const matches=await _pool.query("SELECT * FROM poker_duels WHERE ended_at IS NULL");
  for(const row of matches.rows){
    const duel:Duel={...row.runtime,id:row.id,ids:[row.first_player,row.second_player],friendly:row.friendly};
    for(const token of duel.ids) state.matches.set(state.users.get(token)!.id,duel);
  }
  return state;
}

async function saveProfileAsync(_client:PoolClient,_state:LeagueState,_token:string){
  const player=_state.users.get(_token)!;
  const {id,name,rating,games,wins,points,month}=player;
  const social=_state.network.get(id);
  await _client.query(`INSERT INTO poker_profiles(id,player,name,form) VALUES($1,$2,$3,$4)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,form=excluded.form`,
    [id,_token,name,social?.form??[]]);
  await _client.query(`INSERT INTO poker_ratings VALUES($1,$2,$3,$4)
    ON CONFLICT(profile) DO UPDATE SET rating=excluded.rating,games=excluded.games,wins=excluded.wins`,[id,rating,games,wins]);
  if(month) await _client.query(`INSERT INTO poker_seasons VALUES($1,$2,$3)
    ON CONFLICT(profile,month) DO UPDATE SET points=excluded.points`,[id,month,points??0]);
  const relations=links.flatMap(kind=>(kind==="follows"?_state.follows?.get(id):social?.[kind])?.map((target,position)=>({kind,target,position}))??[]);
  await _client.query("DELETE FROM poker_relations WHERE owner=$1",[id]);
  if(relations.length) await _client.query(`INSERT INTO poker_relations
    SELECT $1,target,kind,position FROM jsonb_to_recordset($2::jsonb) AS links(target uuid,kind text,position int)`,[id,JSON.stringify(relations)]);
  await _client.query("DELETE FROM poker_meetings WHERE owner=$1",[id]);
  if(social?.recent.length) await _client.query(`INSERT INTO poker_meetings
    SELECT $1,id,position,wins,losses,ties FROM jsonb_to_recordset($2::jsonb)
    AS meetings(id uuid,position int,wins int,losses int,ties int)`,[id,JSON.stringify(social.recent.map((item,position)=>({...item,position})))]);
}

export async function leagueRepositoryAsync(_pool:Pool){
  const state=await loadAsync(_pool);
  const changed=new Set<string>();
  const completed=new Map<Duel,Outcome[]>();
  const dirty = new Set<Duel>();
  state.onDuelChange = _duel => dirty.add(_duel);
  const samples:Sample[]=[];
  state.onHand=duel=>{
    for(const player of duel.ids){
      samples.push({player,automatic:!!duel.usedAuto?.includes(player),
        counts:handCounts(duel.game,state.users.get(player)!.id)});
    }
  };
  state.onChange=token=>changed.add(token);
  state.onFinish=(duel,outcomes)=>{
    dirty.delete(duel);
    for(const token of duel.ids) changed.add(token);
    completed.set(duel,outcomes);
  };
  async function saveAsync(){
    const updates=new Map<Duel,string>();
    for(const duel of dirty){
      const {game,deadline,reconnectUntil,offline,auto,usedAuto,coaching,reactions,missed}=duel;
      const json=JSON.stringify({game,deadline,reconnectUntil,offline,auto,usedAuto,coaching,reactions,missed,buyIn:duel.buyIn});
      updates.set(duel,json);
    }
    if(!changed.size && !updates.size && !completed.size && !samples.length) return;
    const client=await _pool.connect();
    try{
      await client.query("BEGIN");
      for(const token of changed) await saveProfileAsync(client,state,token);
      for(const sample of samples) await saveCountsAsync(client,"duel",sample);
      for(const [duel,runtime] of updates){
        await client.query(`INSERT INTO poker_duels(id,first_player,second_player,friendly,runtime)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET runtime=excluded.runtime`,
          [duel.id,...duel.ids,!!duel.friendly,runtime]);
      }
      for(const token of changed){
        const id=state.users.get(token)!.id;
        if(!state.results.has(id)) await client.query("UPDATE poker_outcomes SET current_result=false WHERE profile=$1 AND current_result",[id]);
      }
      for(const [duel,outcomes] of completed){
        const closed=await client.query("UPDATE poker_duels SET ended_at=now(),runtime=NULL WHERE id=$1 AND ended_at IS NULL",[duel.id]);
        if(!closed.rowCount) throw new Error("Duel already settled or missing");
        if(duel.buyIn){
          const stakes=await client.query("DELETE FROM poker_stakes WHERE player=ANY($1::uuid[]) AND room='ranked-v1' AND amount=$2",[duel.ids,duel.buyIn]);
          if(stakes.rowCount!==2 || outcomes.reduce((sum,result)=>sum+(result.chipDelta??0),0)!==0) throw new Error("Invalid duel settlement");
        }
        for(const [index,result] of outcomes.entries()){
          const player=state.users.get(duel.ids[index])!;
          if(result.chipDelta!=null) await settleChipsAsync(client,{
            player:duel.ids[index],name:player.name,net:result.chipDelta,automatic:false,hand:duel.game.handNumber,session_id:duel.id
          },duel.id);
          await client.query("UPDATE poker_outcomes SET current_result=false WHERE profile=$1 AND current_result",[player.id]);
          await client.query(`INSERT INTO poker_outcomes(duel,profile,opponent,opponent_name,friendly,score,delta,rating_after,reason,stacks,review,current_result,chip_delta)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [duel.id,player.id,result.opponentId,result.opponent,result.friendly,result.score,result.delta,player.rating,
              result.reason,result.stacks,result.review,state.results.get(player.id)===result,result.chipDelta]);
        }
      }
      await client.query("COMMIT");
      samples.length=0;
      dirty.clear();
      changed.clear();
      completed.clear();
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  }
  return {state,saveAsync};
}
