import type {Pool} from "pg";
import {plans,dailyReviews} from "../../../lib/plus";
import {verifyLogin} from "../auth";
import {review} from "./review";

export function plusHandler(pool:Pool,databaseUrl:string,changed:()=>void){
  const sandbox=process.env.PLUS_SANDBOX==="true" && process.env.NODE_ENV!=="production"
    && (process.env.API_HOST??"127.0.0.1")==="127.0.0.1" && new URL(databaseUrl).pathname.endsWith("_test");
  return async (request:Request,register:(provider:string,subject:string)=>Promise<string>)=>{
    const body=await request.json();
    const subject=verifyLogin(body);
    if(!subject) return new Response(null,{status:401});
    const {rows:[account]}=await pool.query(`SELECT login.player,premium_until,
      premium_until>now() AS active,coalesce(attempts,0) AS used
      FROM poker_logins login JOIN poker_players ON poker_players.id=login.player
      LEFT JOIN poker_review_usage usage ON usage.player=login.player AND usage.demo=$3
        AND usage.day=(now() AT TIME ZONE 'UTC')::date
      WHERE login.provider=$1 AND login.subject=$2`,
      [body.provider,subject,sandbox]);
    const player:string|undefined=account?.player??(sandbox && body.provider==="web" && body.action==="create"?
      await register(body.provider,subject):undefined);
    const key=sandbox?"":process.env.POKER_REVIEW_KEY;
    if(body.action==="status") return Response.json({sandbox,until:account?.active?account.premium_until:null,
      remaining:Math.max(0,dailyReviews-(account?.used??0)),reviews:sandbox || !!key});
    if(!player) return new Response(null,{status:403});
    if(body.action==="review"){
      if(!account.active || (!sandbox && !key)) return new Response(null,{status:403});
      let day:string;
      return review(new Request(request.url,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({decisions:body.decisions,language:body.language})}),key??"",{
        async reserve(){
          const result=await pool.query(`INSERT INTO poker_review_usage AS usage(player,demo) VALUES($1,$2)
            ON CONFLICT(player,day,demo) DO UPDATE SET attempts=usage.attempts+1
            WHERE usage.attempts<$3 RETURNING day::text`,[player,sandbox,dailyReviews]);
          day=result.rows[0]?.day;
          return !!day;
        },
        async record(ok,cost){
          await pool.query(`UPDATE poker_review_usage SET completed=completed+$4,billed=billed+$5,
            cost_usd=cost_usd+$6 WHERE player=$1 AND day=$2 AND demo=$3`,
            [player,day,sandbox,Number(ok),Number(cost!==undefined),cost??0]);
        },
      });
    }
    if(!sandbox || body.provider!=="web") return new Response(null,{status:403});
    const plan=plans.find(item=>item.days===body.days);
    if(!plan || typeof body.id!=="string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.id))
      return new Response(null,{status:400});
    if(!["create","activate","refund"].includes(body.action)) return new Response(null,{status:400});
    const client=await pool.connect();
    try{
      await client.query("BEGIN");
      await client.query("SELECT id FROM poker_players WHERE id=$1 FOR UPDATE",[player]);
      const params=[body.id,player,plan.days,plan.rubles];
      if(body.action==="create"){
        await client.query(`INSERT INTO poker_demo_orders(id,player,days,rubles) VALUES($1,$2,$3,$4)
          ON CONFLICT DO NOTHING`,params);
      }else if(body.action==="activate"){
        const order=await client.query(`UPDATE poker_demo_orders SET activated_at=now()
          WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4 AND activated_at IS NULL`,params);
        if(order.rowCount) await client.query(`UPDATE poker_players SET premium_until=
          greatest(now(),premium_until)+$2*interval '24 hours' WHERE id=$1`,[player,plan.days]);
      }else if(body.action==="refund"){
        const order=await client.query(`UPDATE poker_demo_orders SET refunded_at=now()
          WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4 AND activated_at IS NOT NULL AND refunded_at IS NULL`,params);
        if(order.rowCount) await client.query(`UPDATE poker_players SET premium_until=premium_until-$2*interval '24 hours' WHERE id=$1`,[player,plan.days]);
      }
      const {rows:[order]}=await client.query(`SELECT activated_at,refunded_at FROM poker_demo_orders
        WHERE id=$1 AND player=$2 AND days=$3 AND rubles=$4`,params);
      await client.query("COMMIT");
      if(!order) return new Response(null,{status:404});
      changed();
      return Response.json({active:!!order.activated_at && !order.refunded_at,refunded:!!order.refunded_at});
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }finally{client.release();}
  };
}
