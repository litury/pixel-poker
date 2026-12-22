import {randomUUID} from "node:crypto";
import {setTimeout as wait} from "node:timers/promises";
import {dealPractice, practiceAction, practiceScreen} from "../lib/telegramPractice.ts";

const name="PixelPokerDevBot";
const token=process.env.TELEGRAM_BOT_TOKEN;
if(!token || process.env.TELEGRAM_BOT!==name) throw new Error("Dev bot only");

async function telegram(method,body={}){
  const response=await fetch("https://api.telegram.org/bot"+token+"/"+method,{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),
    signal:AbortSignal.timeout(method==="getUpdates"?35000:8000)
  });
  const data=await response.json();
  if(!data.ok) throw Object.assign(new Error(method),{code:data.error_code,retry:data.parameters?.retry_after});
  return data.result;
}

const sessions=new Map();
const busy=new Set();
async function display(chat,state,messageId){
  const revision=randomUUID().slice(0,12);
  const {text,rows}=practiceScreen(state);
  const keyboard=rows.map(row=>row.map(({text,action,style})=>({text,style,callback_data:revision+":"+action})));
  const body={chat_id:chat,message_id:messageId,parse_mode:"HTML",text,reply_markup:{inline_keyboard:keyboard}};
  const sent=await telegram(messageId?"editMessageText":"sendMessage",body);
  sessions.set(chat,{state,revision,messageId:sent.message_id,at:Date.now()});
}

async function handle(update){
  const query=update.callback_query;
  const message=query?.message??update.message;
  if(message?.chat?.type!=="private") return;
  const chat=message.chat.id;
  if(chat!==(query?.from??message.from)?.id) return;
  const answer=text=>telegram("answerCallbackQuery",{callback_query_id:query.id,text}).catch(()=>{});
  const session=sessions.get(chat);
  if(busy.has(chat)) return query?answer("Обновляю стол…"):undefined;
  const [revision,action]=(query?.data??"").split(":");
  if(query && (!session || session.revision!==revision || session.messageId!==message.message_id)){
    return answer("Стол обновился. Откройте /play");
  }
  busy.add(chat);
  try{
    if(query){
      void answer();
      await display(chat,practiceAction(session.state,action),session.messageId);
      return;
    }
    const command=message.text?.split(/[ @]/)[0].toLowerCase();
    if(command==="/help"){
      await telegram("sendMessage",{chat_id:chat,text:"Тестовый стол • 5 ботов • 200 фишек на раздачу. Без таймера. Рейтинг и баланс основной игры не меняются.\n\n/play Продолжить\n/new Новая рука\n/daily Раздача дня\n\nПосле перезапуска бота стол сбросится."});
      return;
    }
    if(!["/start","/play","/new","/daily"].includes(command)) return;
    let state=command==="/new"||!session?dealPractice():session.state;
    if(command==="/daily"&&state.mode!=="daily") state=practiceAction({...state,mode:"play"},"daily");
    await display(chat,state);
  }catch(error){
    console.warn("Practice update failed",error.code??error.name);
    if(error.retry) await wait(Math.min(error.retry,60)*1000);
    if(error.code!==403) await telegram("sendMessage",{chat_id:chat,text:"Не удалось обновить стол. Нажмите /play, чтобы продолжить."}).catch(()=>{});
  }finally{
    busy.delete(chat);
  }
}

async function run(){
  if((await telegram("getMe")).username!==name || (await telegram("getWebhookInfo")).url) throw new Error("Unexpected bot");
  const commands=[["start","За стол"],["play","Продолжить"],["new","Новая рука"],["daily","Раздача дня"],["help","Как играть"]].map(([command,description])=>({command,description}));
  for(const language_code of ["","ru"]) await telegram("setMyCommands",{commands,language_code,scope:{type:"all_private_chats"}});
  console.log("Ready",name);
  let offset=0;
  for(;;){
    try{
      const updates=await telegram("getUpdates",{offset,timeout:20,allowed_updates:["message","callback_query"]});
      for(const update of updates){
        offset=update.update_id+1;
        void handle(update).catch(error=>console.warn("Update failed",error.name));
      }
      for(const [chat,session] of sessions) if(Date.now()-session.at>86400000) sessions.delete(chat);
    }catch(error){
      console.warn("Polling failed",error.code??error.name);
      await wait((error.retry??2)*1000);
    }
  }
}
run().catch(error=>{console.error("Dev startup failed",error.code??error.name);process.exitCode=1;});
