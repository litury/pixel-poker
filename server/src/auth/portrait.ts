import {randomUUID} from "node:crypto";
import sharp from "sharp";
import {vkName,vkPhoto} from "../../../lib/room/vkPhoto";
import {telegramPreview} from "../../../lib/room/telegram";
import type {TableProfile} from "../../../lib/room/protocol";

export function tableIdentity(_login:{provider:TableProfile["platform"];proof:string},_verifiedSubject?:string){
  const profile:TableProfile={platform:_login.provider};
  if(_login.provider==="vk" && _verifiedSubject && process.env.VK_SERVICE_TOKEN){
    profile.photo="/api/portrait/"+randomUUID();
    return {profile,vkId:_verifiedSubject};
  }
  const preview=_login.provider==="telegram" ? telegramPreview(_login.proof) : undefined;
  if(!preview || preview.id!==_verifiedSubject) return {profile};
  profile.displayName=preview.fullName;
  if(!preview.photo) return {profile};
  profile.photo="/api/portrait/"+randomUUID();
  return {profile,source:preview.photo};
}

async function lookupVKAsync(_id:string,_photo:boolean){
  const token=process.env.VK_SERVICE_TOKEN;
  if(!token) return;
  const response=await fetch("https://api.vk.com/method/users.get",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(3500),
    body:new URLSearchParams({access_token:token,user_ids:_id,fields:_photo?"photo_200,photo_100":"",v:"5.199"}),
  });
  if(!response.ok) return;
  const user=(await response.json()).response?.[0];
  if(String(user?.id)===_id && !user.deactivated) return user;
}

async function downloadAsync(_url:string){
  const signal=AbortSignal.timeout(3500);
  let response=await fetch(_url,{redirect:"manual",signal});
  if(response.status>=300 && response.status<400){
    await response.body?.cancel();
    const location=response.headers.get("location");
    if(!location || !/^https:\/\/(t\.me|telegram\.org)\/i\/userpic\//i.test(_url)) return;
    const target=new URL(location);
    if(target.protocol!=="https:" || target.port || target.username || target.password ||
      !/^cdn\d+\.telesco\.pe$/i.test(target.hostname)) return;
    response=await fetch(target,{redirect:"error",signal});
  }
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
    register(_identity:ReturnType<typeof tableIdentity>,_onName?:()=>void){
      const {profile,source,vkId}=_identity;
      const path=profile.photo;
      let released=false;
      let lookup:ReturnType<typeof lookupVKAsync>|undefined;
      const userAsync=()=>lookup??=lookupVKAsync(vkId!,!!path).catch(async()=>{
        await new Promise(resolve=>setTimeout(resolve,500));
        if(!released) return lookupVKAsync(vkId!,!!path).catch(()=>undefined);
      });
      if(vkId){
        void userAsync().then(user=>{
          if(released || !user) return;
          const name=vkName(user,true);
          if(!vkPhoto(user.photo_200) && !vkPhoto(user.photo_100)) delete profile.photo;
          if(name) profile.displayName=name;
          _onName?.();
        });
      }
      const release=()=>{
        released=true;
        if(path) active.delete(path);
      };
      if(!path || (!source && !vkId)) return release;
      let pending:ReturnType<typeof downloadAsync>|undefined;
      let retryAt=0;
      active.set(path,async()=>{
        if(Date.now()<retryAt) return;
        if(!pending){
          const resolveAsync=async()=>{
            const user=vkId && await userAsync();
            if(!user) lookup=undefined;
            const url=source??vkPhoto(user?.photo_200)??vkPhoto(user?.photo_100);
            if(url) return downloadAsync(url);
          };
          pending=resolveAsync().catch(()=>undefined).then(image=>{
            if(!image){pending=undefined;retryAt=Date.now()+1000;}
            return image;
          });
        }
        return pending;
      });
      return release;
    },
    async readAsync(_path:string){return active.get(_path)?.();}
  };
}
