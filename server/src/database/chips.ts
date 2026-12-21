import type {Pool,PoolClient} from "pg";
import {DAILY_CHIPS,INITIAL_CHIPS,type ChipBoard,type ChipRank,type Wallet} from "../../../lib/room/progress";
import {START_STACK} from "../../../lib/room/protocol";
import type {QuickResult} from "../progression";

export async function settleChips(client:PoolClient,result:QuickResult){
  const {player,net,automatic,hand}=result;
  const name=result.name??"Игрок";
  const created=await client.query(`INSERT INTO poker_wallets(player,name,balance) VALUES($1,$2,$3)
    ON CONFLICT(player) DO NOTHING`,[player,name,INITIAL_CHIPS]);
  const log=(kind:string,amount:number,number?:number)=>client.query(
    "INSERT INTO poker_chip_log(player,kind,amount,hand) VALUES($1,$2,$3,$4)",[player,kind,amount,number]);
  if(created.rowCount) await log("start",INITIAL_CHIPS);
  const {rows:[current]}=await client.query(`SELECT balance,bonus_day<(now() AT TIME ZONE 'UTC')::date AS daily
    FROM poker_wallets WHERE player=$1 FOR UPDATE`,[player]);
  const daily=current.daily?DAILY_CHIPS:0;
  if(daily) await log("daily",daily);
  const carry=created.rowCount?Math.max(0,(result.startStack??0)-INITIAL_CHIPS):0;
  if(carry) await log("carry",carry);
  const remaining=Number(current.balance)+daily+carry+net;
  if(remaining<0) throw new Error("Chip balance below zero");
  if(net) await log(automatic?"auto":"manual",net,hand);
  if(!remaining) await log("refill",START_STACK);
  const balance=remaining||START_STACK;
  await client.query(`UPDATE poker_wallets SET name=$2,balance=$3,manual_net=manual_net+$4,
    peak=greatest(peak,$3::bigint,$6),biggest_pot=greatest(biggest_pot,$7),
    manual_hands=manual_hands+$5,bonus_day=(now() AT TIME ZONE 'UTC')::date WHERE player=$1`,
    [player,name,balance,automatic?0:net,automatic?0:1,Number(current.balance)+daily+carry,result.biggestPot??0]);
  return {balance,bonus:daily+carry+(remaining?0:START_STACK)};
}

export async function wallet(pool:Pool,player?:string):Promise<Wallet>{
  const {rows:[row]}=await pool.query<Wallet>(`SELECT balance::float8,
    peak::float8,biggest_pot::float8 AS "biggestPot",daily.today,daily.played,
    (SELECT json_agg(to_jsonb(entry)-'id' ORDER BY id DESC) FROM (
      SELECT id,kind,amount,hand,created_at AS at FROM poker_chip_log
      WHERE player=$1 ORDER BY id DESC LIMIT 20
    ) entry) AS entries FROM poker_wallets CROSS JOIN (
      SELECT coalesce(sum(amount),0)::float8 AS today,
        coalesce(sum(amount) FILTER (WHERE kind IN ('manual','auto')),0)::float8 AS played
      FROM poker_chip_log WHERE player=$1 AND created_at>=date_trunc('day',now(),'UTC') AND kind<>'start'
    ) daily WHERE player=$1`,[player]);
  return row??{balance:INITIAL_CHIPS,peak:INITIAL_CHIPS,biggestPot:0,today:0,played:0,entries:[{kind:"start",amount:INITIAL_CHIPS,at:""}]};
}

export async function chipBoard(pool:Pool,player:string|undefined,ids:string[],weekly=false):Promise<ChipBoard>{
  const {rows}=await pool.query<ChipRank & {own:boolean}>(`WITH scores AS (
    SELECT result.player,sum(result.net) AS profit FROM poker_quick_results result
      JOIN poker_chip_log start_log ON start_log.player=result.player AND start_log.kind='start'
      WHERE $2 AND NOT result.automatic AND result.played_at>=date_trunc('week',now(),'UTC')
        AND result.played_at>=start_log.created_at GROUP BY result.player
    UNION ALL SELECT player,manual_net FROM poker_wallets WHERE NOT $2 AND manual_hands>0
  ), ranked AS (
    SELECT coalesce(p.id,w.public_id) AS id,coalesce(p.name,w.name) AS name,coalesce(a.portrait_slot,p.avatar) AS avatar,p.form,
      coalesce(r.rating,1000) AS rating,coalesce(r.games,0) AS games,coalesce(r.wins,0) AS wins,
      w.balance::float8,scores.profit::float8 AS profit,p.id IS NULL AS guest,w.player=$1 AS own,
      row_number() OVER (ORDER BY scores.profit DESC,w.public_id)::int AS place
    FROM scores JOIN poker_wallets w USING(player) LEFT JOIN poker_profiles p USING(player) LEFT JOIN poker_ratings r ON r.profile=p.id
    JOIN poker_players a ON a.id=w.player
    WHERE NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=w.player)
  ) SELECT * FROM ranked WHERE place<=50 OR own ORDER BY place`,[player,weekly]);
  const balances=await pool.query(`SELECT p.id,coalesce(w.balance,$2)::float8 AS balance
    FROM poker_profiles p LEFT JOIN poker_wallets w USING(player)
    WHERE p.id=ANY($1::uuid[]) AND NOT EXISTS (SELECT FROM poker_private_profiles WHERE player=p.player)`,[ids,INITIAL_CHIPS]);
  return {rows:rows.slice(0,50),mine:rows.find(entry=>entry.own),
    balances:Object.fromEntries(balances.rows.map(entry=>[entry.id,entry.balance]))};
}
