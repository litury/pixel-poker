import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir,readFile,rename,rm} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";

const model="elevenlabs/eleven-v4";
const output="public/voice/en";
const lines=JSON.parse(await readFile("scripts/voice-lines.en.json","utf8"));
const jobs=Object.entries(lines).flatMap(([topic,phrases])=>phrases.map((input,index)=>({
  input,file:output+"/"+topic+"-"+index+".mp3"
}))).filter(({file})=>!existsSync(file));
const catalog=await fetch("https://openrouter.ai/api/v1/models?output_modalities=speech");
const {pricing,supported_voices}=(await catalog.json()).data.find(entry=>entry.id===model);
const voice="brian";
const price=Number(pricing.prompt);
if(!supported_voices.includes(voice) || !(price>0 && price<=0.00008) || Number(pricing.completion)!==0 || Number(pricing.request??0)!==0) throw new Error("Check TTS pricing and voice");
const estimate=jobs.reduce((sum,job)=>sum+Math.max(job.input.length,60)*price,0);
console.log(jobs.length,"clips, conservative estimate USD",estimate.toFixed(4));
if(!process.argv.includes("--generate") || !jobs.length) process.exit(0);
if(estimate>0.85 || !process.env.OPENROUTER_API_KEY) throw new Error("Check budget and OPENROUTER_API_KEY");
execFileSync("ffmpeg",["-version"]);
await mkdir(output,{recursive:true});
const headers={Authorization:"Bearer "+process.env.OPENROUTER_API_KEY};
async function usage(){
  const response=await fetch("https://openrouter.ai/api/v1/key",{headers});
  const value=(await response.json()).data?.usage;
  if(!Number.isFinite(value)) throw new Error("Cannot verify usage");
  return value;
}
const start=await usage();
for(const [index,{input,file}] of jobs.entries()){
  if(index%10===0 && await usage()-start>0.80) throw new Error("Usage limit reached");
  const response=await fetch("https://openrouter.ai/api/v1/audio/speech",{
    method:"POST",headers:{...headers,"Content-Type":"application/json"},
    body:JSON.stringify({model,voice,input,response_format:"mp3"}),signal:AbortSignal.timeout(45000)
  });
  if(!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) throw new Error(file+" HTTP "+response.status);
  const audio=Buffer.from(await response.arrayBuffer());
  const temp=file+".partial.mp3";
  try{
    execFileSync("ffmpeg",["-v","error","-y","-i","pipe:0","-af","silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04,highpass=f=75,loudnorm=I=-19:TP=-2:LRA=7","-ar","22050","-ac","1","-b:a","48k","-map_metadata","-1",temp],{input:audio});
    const duration=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",temp]));
    if(!(duration>0.25 && duration<9)) throw new Error(file+" unexpected duration "+duration);
    await rename(temp,file);
  }finally{await rm(temp,{force:true});}
  if(index%10===9) console.log(index+1,"done");
}
await wait(1500);
console.log("Key usage delta USD",(await usage()-start).toFixed(6));
