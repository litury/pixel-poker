import type {Database} from "../database";
import {requestSubject} from "../auth";

export function daily(_database:Database){
  return async (request:Request)=>{
    const data=await request.json();
    const subject=requestSubject(request,data);
    if(!subject) return new Response(null,{status:401});
    const day=new Date().toISOString().slice(0,10);
    if(data.choice!==undefined && (data.day!==day || ![0,1].includes(data.choice))) return new Response(null,{status:400});
    const player=data.choice===undefined ? await _database.lookupAsync(data.provider,subject)
      : await _database.playerAsync(data.provider,subject);
    if(!player) return Response.json({day});
    return Response.json({day,...await _database.dailyAsync(day,player,data.choice)});
  };
}
