import {counterEvents} from "../../../lib/analytics";
import type {Database} from "../database";

export function counters(_save:Database["countAsync"]){
  return async (request:Request)=>{
    if(request.headers.get("content-type")!=="application/json") return new Response(null,{status:415});
    const data=await request.json().catch(()=>null);
    const {platform,event,elapsed}=data??{};
    if(!["web","telegram","vk","android","ios"].includes(platform) || !counterEvents.includes(event)
      || Object.keys(data).some(key=>!["platform","event","elapsed"].includes(key))
      || (elapsed!==undefined && ((event!=="first_action" && event!=="table_wait") || !Number.isSafeInteger(elapsed) || elapsed<0 || elapsed>3600000 || elapsed%1000!==0))){
      return new Response(null,{status:400});
    }
    await _save(platform,event,1,elapsed);
    return new Response(null,{status:204});
  };
}
