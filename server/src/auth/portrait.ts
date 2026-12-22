import {randomUUID} from "node:crypto";
import sharp from "sharp";
import {vkPhoto} from "../../../lib/room/vkPhoto";
import {telegramPreview} from "../../../lib/room/telegram";
import type {TableProfile} from "../../../lib/room/protocol";

export function tableIdentity(_login:{provider:TableProfile["platform"];proof:string;shareTelegram?:boolean;shareFullName?:boolean;shareLink?:boolean;hidePhoto?:boolean;shareVK?:boolean;avatar?:number},_verifiedSubject?:string){
  const profile:TableProfile={platform:_login.provider};
  const slot=_login.avatar;
  if(typeof slot==="number" && Number.isInteger(slot) && slot>=0 && slot<6) profile.avatar=slot;
  if(_login.provider==="vk" && _login.shareVK===true && !_login.hidePhoto && _verifiedSubject && process.env.VK_SERVICE_TOKEN){
    profile.photo="/api/portrait/"+randomUUID();
    return {profile,vkId:_verifiedSubject};
  }
  const preview=_login.provider==="telegram" && _login.shareTelegram===true ? telegramPreview(_login.proof) : undefined;
  if(preview){
    profile.displayName=_login.shareFullName===true?preview.fullName:preview.name;
    if(!preview.photo && !_login.hidePhoto) profile.monogram=true;
    if(_login.shareLink===true && preview.username) profile.telegramUsername=preview.username;
  }
  if(!preview?.photo || _login.hidePhoto===true) return {profile};
  profile.photo="/api/portrait/"+randomUUID();
  return {profile,source:preview.photo};
}

async function lookupVKAsync(_id:string){
  const token=process.env.VK_SERVICE_TOKEN;
  if(!token) return;
  const response=await fetch("https://api.vk.com/method/users.get",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(3500),
    body:new URLSearchParams({access_token:token,user_ids:_id,fields:"photo_200,photo_100",v:"5.199"}),
  });
  if(!response.ok) return;
  const user=(await response.json()).response?.[0];
  if(String(user?.id)===_id) return vkPhoto(user.photo_200)??vkPhoto(user.photo_100);
}

async function downloadAsync(_url:string){
  const response=await fetch(_url,{redirect:"error",signal:AbortSignal.timeout(3500)});
  const type=response.headers.get("content-type")?.split(";")[0].trim();
  if(!response.ok || !response.body || !type || !["image/jpeg","image/svg+xml","image/png","image/webp"].includes(type)) {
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
  const input=sharp(image,{limitInputPixels:4096*4096});
  const format=(await input.metadata()).format;
  if(format && ["jpeg","svg","webp","png"].includes(format)){
    return input.autoOrient().resize(160,160).flatten({background:"#191832"}).jpeg().toBuffer();
  }
}

export function portraits(){
  const active=new Map<string,()=>Promise<Buffer|undefined>>();
  return {
    register(_identity:ReturnType<typeof tableIdentity>){
      const {profile,source,vkId}=_identity;
      const path=profile.photo;
      if(!path || (!source && !vkId)) return;
      let pending:ReturnType<typeof downloadAsync>|undefined;
      let retryAt=0;
      active.set(path,async()=>{
        if(Date.now()<retryAt) return;
        if(!pending){
          const resolveAsync=async()=>{
            const url=source??(vkId && await lookupVKAsync(vkId));
            if(url) return downloadAsync(url);
          };
          pending=resolveAsync().catch(()=>undefined).then(image=>{
            if(!image){pending=undefined;retryAt=Date.now()+1000;}
            return image;
          });
        }
        return pending;
      });
      return ()=>active.delete(path);
    },
    async readAsync(_path:string){return active.get(_path)?.();}
  };
}
