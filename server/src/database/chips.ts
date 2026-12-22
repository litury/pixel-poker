import type {Pool,PoolClient} from "pg";
import {DAILY_CHIPS,DAILY_REFILLS,INITIAL_CHIPS,type ChipBoard,type ChipRank,type Wallet} from "../../../lib/room/progress";
import {START_STACK} from "../../../lib/room/protocol";
import type {QuickResult} from "../progression";

export async function restoreStakesAsync(_pool:Pool){
  const client=await _pool.connect();
  try{
    await client.query("BEGIN");
    await client.query("DELETE FROM poker_stakes");
    await client.query(`INSERT INTO poker_stakes(player,room,amount)
      SELECT token.key::uuid,code,(seat->>'stack')::bigint FROM poker_rooms
      CROSS JOIN LATERAL jsonb_each_text(state->'tokens') token
      CROSS JOIN LATERAL jsonb_array_elements(state->'seats') seat
      WHERE code LIKE 'quick:%' AND seat->>'seatId'=token.value
      UNION ALL SELECT unnest(ARRAY[first_player,second_player]),'ranked-v1',(runtime->>'buyIn')::int
      FROM poker_duels WHERE ended_at IS NULL AND runtime->>'buyIn' IS NOT NULL`);
    await client.query("COMMIT");
  }catch(error){
    await client.query("ROLLBACK");
    throw error;
  }finally{client.release();}
}

export async function reserveAsync(_pool:Pool,_player:string,_room:string,_amount:number){
  const client=await _pool.connect();
  try{
    await client.query("BEGIN");
    const stake=await client.query(`INSERT INTO poker_stakes VALUES($1,$2,$3)
      ON CONFLICT(player) DO NOTHING`,[_player,_room,_amount]);
    if(!stake.rowCount){
      await client.query("ROLLBACK");
      return "Сначала покиньте другой стол или отмените поиск";
    }
    const {rows:[wallet]}=await client.query("SELECT balance FROM poker_wallets WHERE player=$1 FOR UPDATE",[_player]);
    const balance=Number(wallet?.balance??INITIAL_CHIPS);
    if(balance<_amount){
      if(_amount!==START_STACK || !await refillAsync(client,_player,balance)){
        await client.query("ROLLBACK");
        return _amount===START_STACK?"Пополнения закончились. Доступна тренировка":"Для дуэли или стола 2/5 нужно "+_amount+" фишек";
      }
      await client.query("UPDATE poker_wallets SET balance=$2 WHERE player=$1",[_player,START_STACK]);
    }
    await client.query("COMMIT");
  }catch(error){
    await client.query("ROLLBACK");
    throw error;
  }finally{client.release();}
}

async function refillAsync(_client:PoolClient,_player:string,_balance:number){
  if(_balance>=START_STACK) return 0;
  const result=await _client.query(`INSERT INTO poker_chip_log(player,kind,amount)
    SELECT $1,'refill',$2 WHERE (SELECT count(*) FROM poker_chip_log
      WHERE player=$1 AND kind='refill' AND created_at>=date_trunc('day',now(),'UTC'))<$3`,
    [_player,START_STACK-_balance,DAILY_REFILLS]);
  return result.rowCount?START_STACK-_balance:0;
}

export async function settleChipsAsync(_client:PoolClient,_result:QuickResult,_duel?:string){
  const {player,net,automatic,hand}=_result;
  const name=_result.name??"Игрок";
  const created=await _client.query(`INSERT INTO poker_wallets(player,name,balance) VALUES($1,$2,$3)
    ON CONFLICT(player) DO NOTHING`,[player,name,INITIAL_CHIPS]);
  const log=(_kind:string,_amount:number,_number?:number)=>_client.query(
    "INSERT INTO poker_chip_log(player,kind,amount,hand) VALUES($1,$2,$3,$4)",[player,_kind,_amount,_number]);
  if(created.rowCount) await log("start",INITIAL_CHIPS);
  const {rows:[current]}=await _client.query(`SELECT balance,bonus_day<(now() AT TIME ZONE 'UTC')::date AS daily
    FROM poker_wallets WHERE player=$1 FOR UPDATE`,[player]);
  const daily=current.daily?DAILY_CHIPS:0;
  if(daily) await log("daily",daily);
  const carry=created.rowCount?Math.max(0,(_result.startStack??0)-INITIAL_CHIPS):0;
  if(carry) await log("carry",carry);
  const remaining=Number(current.balance)+daily+carry+net;
  if(remaining<0) throw new Error("Chip balance below zero");
  if(_duel) await _client.query("INSERT INTO poker_chip_log(player,kind,amount,duel) VALUES($1,'duel',$2,$3)",[player,net,_duel]);
  else await log(automatic?"auto":"manual",net,hand);
  const refill=await refillAsync(_client,player,remaining);
  const balance=remaining+refill;
  await _client.query(`UPDATE poker_wallets SET name=$2,balance=$3,manual_net=manual_net+$4,
    peak=greatest(peak,$3::bigint,$6),biggest_pot=greatest(biggest_pot,$7),
    manual_hands=manual_hands+$5,bonus_day=(now() AT TIME ZONE 'UTC')::date WHERE player=$1`,
    [player,name,balance,automatic||_duel?0:net,automatic||_duel?0:1,Number(current.balance)+daily+carry,_result.biggestPot??0]);
  return {balance,bonus:daily+carry+refill};
}

export async function walletAsync(_pool:Pool,_player?:string):Promise<Wallet>{
  const {rows:[row]}=await _pool.query<Wallet>(`SELECT balance::float8,
    coalesce((SELECT amount FROM poker_stakes WHERE player=$1),0)::float8 AS reserved,
    greatest(0,$2::int-daily.refills) AS refills,
    peak::float8,biggest_pot::float8 AS "biggestPot",daily.today,daily.played,
    (SELECT json_agg(to_jsonb(entry)-'id' ORDER BY id DESC) FROM (
      SELECT id,kind,amount,hand,created_at AS at FROM poker_chip_log
      WHERE player=$1 ORDER BY id DESC LIMIT 20
    ) entry) AS entries FROM poker_wallets CROSS JOIN (
      SELECT coalesce(sum(amount),0)::float8 AS today,
      count(*) FILTER (WHERE kind='refill')::int AS refills,
      coalesce(sum(amount) FILTER (WHERE kind IN ('manual','auto','duel')),0)::float8 AS played
      FROM poker_chip_log WHERE player=$1 AND created_at>=date_trunc('day',now(),'UTC') AND kind<>'start'
    ) daily WHERE player=$1`,[_player,DAILY_REFILLS]);
  if(row) return row;
  const reserved=_player?Number((await _pool.query("SELECT amount FROM poker_stakes WHERE player=$1",[_player])).rows[0]?.amount??0):0;
  return {balance:INITIAL_CHIPS,reserved,refills:DAILY_REFILLS,peak:INITIAL_CHIPS,biggestPot:0,today:0,played:0,entries:[{kind:"start",amount:INITIAL_CHIPS,at:""}]};
}

export async function chipBoardAsync(_pool:Pool,_player:string|undefined,_ids:string[],_weekly=false):Promise<ChipBoard>{
  const {rows}=await _pool.query<ChipRank & {own:boolean}>(`WITH scores AS (
    SELECT player,sum(amount) AS profit FROM poker_chip_log
      WHERE kind IN ('manual','auto','duel') AND (NOT $2::boolean OR created_at>=date_trunc('week',now(),'UTC'))
      GROUP BY player
  ), ranked AS (
    SELECT a.pixel_id AS id,coalesce(p.name,w.name) AS name,a.profile,p.form,
      coalesce(r.rating,1000) AS rating,coalesce(r.games,0) AS games,coalesce(r.wins,0) AS wins,
      w.balance::float8,scores.profit::float8 AS profit,p.id IS NULL AS guest,w.player=$1 AS own,
      row_number() OVER (ORDER BY scores.profit DESC,w.public_id)::int AS place
    FROM scores JOIN poker_wallets w USING(player) LEFT JOIN poker_profiles p USING(player) LEFT JOIN poker_ratings r ON r.profile=p.id
    JOIN poker_public_identity a ON a.player=w.player
    WHERE NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=w.player)
  ) SELECT * FROM ranked WHERE place<=50 OR own ORDER BY place`,[_player,_weekly]);
  const balances=await _pool.query(`SELECT p.id,coalesce(w.balance,$2)::float8 AS balance
    FROM poker_profiles p LEFT JOIN poker_wallets w USING(player)
    WHERE p.id=ANY($1::uuid[]) AND NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=p.player)`,[_ids,INITIAL_CHIPS]);
  return {rows:rows.slice(0,50),mine:rows.find(entry=>entry.own),
    balances:Object.fromEntries(balances.rows.map(entry=>[entry.id,entry.balance]))};
}
