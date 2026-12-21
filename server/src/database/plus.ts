import type { Pool } from "pg";
import { dailyReviews, type plans } from "../../../lib/plus";

interface PlusAccount {
  player: string;
  premium_until: Date | null;
  active: boolean | null;
  used: number;
}

export function plusRepository(_pool: Pool, _changed: () => void) {
  async function accountAsync(_provider: string, _subject: string, _sandbox: boolean) {
    const {rows:[account]}=await _pool.query<PlusAccount>(`SELECT login.player,premium_until,
      premium_until>now() AS active,coalesce(attempts,0) AS used
      FROM poker_logins login JOIN poker_players ON poker_players.id=login.player
      LEFT JOIN poker_review_usage usage ON usage.player=login.player AND usage.demo=$3
        AND usage.day=(now() AT TIME ZONE 'UTC')::date
      WHERE login.provider=$1 AND login.subject=$2`,
      [_provider, _subject, _sandbox]);
    return account;
  }

  function usage(_player: string, _sandbox: boolean) {
    let day: string;
    return {
      async reserve(){
        const result=await _pool.query(`INSERT INTO poker_review_usage AS usage(player,demo) VALUES($1,$2)
          ON CONFLICT(player,day,demo) DO UPDATE SET attempts=usage.attempts+1
          WHERE usage.attempts<$3 RETURNING day::text`,[_player,_sandbox,dailyReviews]);
        day=result.rows[0]?.day;
        return !!day;
      },
      async record(_ok: boolean, _cost?: number){
        await _pool.query(`UPDATE poker_review_usage SET completed=completed+$4,billed=billed+$5,
          cost_usd=cost_usd+$6 WHERE player=$1 AND day=$2 AND demo=$3`,
          [_player,day,_sandbox,Number(_ok),Number(_cost!==undefined),_cost??0]);
      },
    };
  }

  async function demoOrderAsync(_player: string, _id: string, _plan: typeof plans[number], _action: "create" | "activate" | "refund") {
    const client=await _pool.connect();
    try{
      await client.query("BEGIN");
      await client.query("SELECT id FROM poker_players WHERE id=$1 FOR UPDATE",[_player]);
      const params=[_id,_player,_plan.days,_plan.rubles];
      if(_action==="create"){
        await client.query(`INSERT INTO poker_demo_orders(id,player,days,rubles) VALUES($1,$2,$3,$4)
          ON CONFLICT DO NOTHING`,params);
      }else if(_action==="activate"){
        const order=await client.query(`UPDATE poker_demo_orders SET activated_at=now()
          WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4 AND activated_at IS NULL`,params);
        if(order.rowCount) await client.query(`UPDATE poker_players SET premium_until=
          greatest(now(),premium_until)+$2*interval '24 hours' WHERE id=$1`,[_player,_plan.days]);
      }else if(_action==="refund"){
        const order=await client.query(`UPDATE poker_demo_orders SET refunded_at=now()
          WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4 AND activated_at IS NOT NULL AND refunded_at IS NULL`,params);
        if(order.rowCount) await client.query(`UPDATE poker_players SET premium_until=premium_until-$2*interval '24 hours' WHERE id=$1`,[_player,_plan.days]);
      }
      const {rows:[order]}=await client.query(`SELECT activated_at,refunded_at FROM poker_demo_orders
        WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4`,params);
      await client.query("COMMIT");
      if(!order) return null;
      _changed();
      return { active: !!order.activated_at && !order.refunded_at, refunded: !!order.refunded_at };
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  }

  return { accountAsync, usage, demoOrderAsync };
}
