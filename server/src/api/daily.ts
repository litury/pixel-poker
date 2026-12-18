import type {Database} from "../database";
import {verifyLogin} from "../auth";

export function daily(database:Database){
  return async (request:Request)=>{
    const data=await request.json();
    const subject=verifyLogin(data);
    if(!subject) return new Response(null,{status:401});
    const day=new Date().toISOString().slice(0,10);
    if(data.choice!==undefined && (data.day!==day || ![0,1].includes(data.choice))) return new Response(null,{status:400});
    const player=await database.playerAsync(data.provider,subject);
    return Response.json({day,...await database.dailyAsync(day,player,data.choice)});
  };
}
