import {randomBytes} from "node:crypto";
import type {Database} from "../database";
import {verifyLogin} from "./index";

export function accountLink(database:Pick<Database,"playerAsync"|"linkAsync">){
  const pending=new Map<string,{player:string;until:number}>();
  return async (request:Request)=>{
    const data=await request.json();
    const subject=verifyLogin(data);
    if(!subject) return new Response(null,{status:401});
    const now=Date.now();
    for(const [code,entry] of pending) if(entry.until<=now) pending.delete(code);
    if(data.action==="issue"){
      if(pending.size>=1000) return new Response(null,{status:429});
      const player=await database.playerAsync(data.provider,subject);
      for(const [code,entry] of pending) if(entry.player===player) pending.delete(code);
      const code=randomBytes(10).toString("hex");
      pending.set(code,{player,until:now+300000});
      return Response.json({code});
    }
    if(data.action!=="redeem" || typeof data.code!=="string") return new Response(null,{status:400});
    const entry=pending.get(data.code);
    if(!entry) return new Response(null,{status:410});
    pending.delete(data.code);
    const linked=await database.linkAsync(data.provider,subject,entry.player);
    return new Response(null,{status:linked?204:409});
  };
}
