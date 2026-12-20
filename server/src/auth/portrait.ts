import {randomUUID} from "node:crypto";
import {telegramPreview} from "../../../lib/room/telegram";
import type {TableProfile} from "../../../lib/room/protocol";

export function tableIdentity(login:{provider:TableProfile["platform"];proof:string;shareTelegram?:boolean;shareFullName?:boolean;shareLink?:boolean;avatar?:number}){
  const profile:TableProfile={platform:login.provider};
  const slot=login.avatar;
  if(typeof slot==="number" && Number.isInteger(slot) && slot>=0 && slot<6) profile.avatar=slot;
  const preview=login.provider==="telegram" && login.shareTelegram===true ? telegramPreview(login.proof) : undefined;
  if(preview){
    profile.displayName=login.shareFullName===true?preview.fullName:preview.name;
    if(login.shareLink===true && preview.username) profile.telegramUsername=preview.username;
  }
  if(!preview?.photo) return {profile};
  profile.photo="/api/portrait/"+randomUUID();
  return {profile,source:preview.photo};
}

async function download(url:string){
  const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(3500)});
  if(!response.ok || !response.body || response.headers.get("content-type")?.split(";")[0]!=="image/jpeg") {
    await response.body?.cancel();
    return;
  }
  const reader=response.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done) break;
    size+=value.length;
    if(size>128*1024){await reader.cancel();return;}
    chunks.push(value);
  }
  const image=Buffer.concat(chunks);
  if(image[0]===255 && image[1]===216) return image;
}

export function portraits(){
  const active=new Map<string,()=>Promise<Buffer|undefined>>();
  return {
    register(identity:ReturnType<typeof tableIdentity>){
      const {profile,source}=identity;
      const path=profile.photo;
      if(!path || !source) return;
      let pending:ReturnType<typeof download>|undefined;
      active.set(path,()=>pending??=download(source).catch(()=>undefined));
      return ()=>active.delete(path);
    },
    async read(path:string){return active.get(path)?.();}
  };
}
