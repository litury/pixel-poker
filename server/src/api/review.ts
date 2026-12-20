import {isOwner} from "@/lib/jev/auth";

const actions=["fold","check","call","raise_small","raise_medium","raise_big","all_in"];
const streets=["preflop","flop","turn","river"];
let nextReview=0;

export async function POST(request:Request){
  if(!isOwner(request)) return new Response(null,{status:401});
  const key=process.env.POKER_REVIEW_KEY;
  if(!key) return new Response(null,{status:503});
  return review(request,key);
}

export async function review(request:Request,key:string,usage?:{
  reserve:()=>Promise<boolean>;
  record:(ok:boolean,cost?:number)=>Promise<void>;
}){
  if(request.headers.get("content-type")!=="application/json") return new Response(null,{status:415});
  const body=await request.json().catch(()=>null);
  const english=body?.language==="en";
  const data=Array.isArray(body)?body:body?.decisions;
  if(!Array.isArray(data) || !data.length || data.length>12) return new Response(null,{status:400});
  const decisions=[];
  for(const entry of data){
    if(!entry || !streets.includes(entry.street) || !actions.includes(entry.chosen) ||
      !actions.includes(entry.coachChoice) || ![entry.equity,entry.potOdds??0].every(value=>Number.isFinite(value)&&value>=0&&value<=1))
      return new Response(null,{status:400});
    const {street,chosen,coachChoice,equity,potOdds}=entry;
    decisions.push({street,chosen,coachChoice,equity,potOdds});
  }
  if(usage){
    if(!await usage.reserve()) return new Response(null,{status:429});
    if(!key){
      await usage.record(true,0);
      const matches=decisions.filter(item=>item.chosen===item.coachChoice).length;
      return Response.json({text:english?"Demo without AI. Coach matches: "+matches+"/"+decisions.length+".":
        "Демо без AI. Ходов в разборе: "+decisions.length+". Совпало с выбором тренера: "+matches+"."});
    }
  }else{
    if(nextReview>Date.now()) return new Response(null,{status:429});
    nextReview=Date.now()+15000;
  }
  let cost:number|undefined;
  let ok=false;
  try {
    const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{
      method:"POST",signal:AbortSignal.timeout(15000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model:"deepseek/deepseek-v4-flash",max_tokens:450,
        messages:[{role:"system",content:"Ты тренер по учебному холдему. По последним решениям дай один пример и одно упражнение. Отвечай только на "+(english?"английском":"русском")+" языке. До трёх коротких предложений без разметки и тире. chosen: ход ученика, coachChoice: совет тренера, equity и potOdds: доли. Не выдумывай карты и результаты. Не обещай выигрыш."},
          {role:"user",content:JSON.stringify(decisions)}]})
    });
    if(!response.ok) throw new Error();
    const data=await response.json();
    if(Number.isFinite(data.usage?.cost) && data.usage.cost>=0) cost=data.usage.cost;
    const text=data.choices?.[0]?.message?.content;
    if(typeof text!=="string" || !text.trim()) throw new Error();
    ok=true;
    return Response.json({text:text.trim().slice(0,800)});
  } catch {
    return new Response(null,{status:502});
  } finally {
    await usage?.record(ok,cost);
  }
}
