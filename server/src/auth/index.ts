import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Database } from "../database";
import {tableIdentity} from "./portrait";
import {mobilePlatform} from "../../../lib/platform";
import {compatible, releasePolicy} from "../api/versions";

type Provider = "web" | "telegram" | "vk";

interface Login {
  provider: Provider;
  proof: string;
}

const verified = new WeakMap<Request,{subject:string;session:string}>();
export function rememberSubject(_request:Request,_subject:string,_session:string){
  verified.set(_request,{subject:_subject,session:_session});
}
export function currentSession(_request:Request) {
  return verified.get(_request)?.session??"";
}
export function requestSubject(_request:Request,_login:Login){
  return verified.get(_request)?.subject ?? verifyLogin(_login);
}

function equal(_actual: string, _expected: string) {
  const actual = Buffer.from(_actual);
  const expected = Buffer.from(_expected);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function verifyLogin(_login: Login, _now = Date.now()) {
  if (!_login || typeof _login.proof !== "string" || _login.proof.length > 16384) return;
  const {provider, proof} = _login;
  if (provider === "web") {
    if (process.env.ALLOW_GUESTS === "false" || !/^[a-zA-Z0-9-]{32,128}$/.test(proof)) return;
    return createHash("sha256").update(proof).digest("hex");
  }
  const data = new URLSearchParams(proof);
  if (new Set(data.keys()).size !== data.size) return;
  const timestamp = Number(data.get(provider === "telegram" ? "auth_date" : "vk_ts"));
  const age = Math.floor(_now / 1000) - timestamp;
  if (!Number.isSafeInteger(timestamp) || age < -60 || age > 3600) return;
  data.sort();
  if (provider === "telegram" && process.env.TELEGRAM_BOT_TOKEN) {
    const hash = data.get("hash") ?? "";
    data.delete("hash");
    const payload = [...data].map(([key,value]) => key + "=" + value).join("\n");
    const secret = createHmac("sha256", "WebAppData").update(process.env.TELEGRAM_BOT_TOKEN).digest();
    if (!equal(hash, createHmac("sha256", secret).update(payload).digest("hex"))) return;
    try {
      const id = JSON.parse(data.get("user") ?? "null")?.id;
      if (Number.isSafeInteger(id) && id > 0) return String(id);
    } catch {}
  }
  if (provider === "vk" && process.env.VK_APP_SECRET && process.env.VK_APP_ID) {
    if (data.get("vk_app_id") !== process.env.VK_APP_ID) return;
    const payload = new URLSearchParams([...data].filter(([key]) => key.startsWith("vk_"))).toString();
    const signature = createHmac("sha256", process.env.VK_APP_SECRET).update(payload).digest("base64url");
    const id = data.get("vk_user_id") ?? "";
    if (equal(data.get("sign") ?? "", signature) && /^[1-9]\d{0,15}$/.test(id)) return id;
  }
}

export function createTickets(_database: Pick<Database, "playerAsync"|"linkedProfileAsync">) {
  const issuing=new Set<{provider:string;subject:string;cancelled:boolean}>();
  const pending = new Map<string, {player:string; alias:string; provider:string; subject:string; session:string; room: string; expires: number; identity:ReturnType<typeof tableIdentity>}>();
  const sweep = setInterval(() => {
    for (const [key, value] of pending) if (value.expires <= Date.now()) pending.delete(key);
  }, 30000);
  sweep.unref();
  return {
    async issueAsync(_request: Request) {
      const data = await _request.json();
      if (!compatible(data?.protocol, data?.version)) {
        return Response.json({error:"incompatible_client", ...releasePolicy}, {status:409});
      }
      const subject = requestSubject(_request,data);
      if (!subject) return new Response(null, {status:401});
      if (typeof data.room !== "string" || !/^(?:[A-Z0-9]{5}|ranked-v1|QUICK-PLAY|QUICK-DEEP)$/.test(data.room)) {
        return new Response(null, {status:400});
      }
      if (pending.size >= 10000) return new Response(null, {status:429});
      const {provider,proof}=data;
      const request={provider,subject,cancelled:false};
      issuing.add(request);
      let player,character;
      try{
        player=await _database.playerAsync(provider,subject);
        character=await _database.linkedProfileAsync(player,provider,subject);
      }finally{
        issuing.delete(request);
      }
      if(request.cancelled || !character) return new Response(null,{status:403});
      const ticket = randomBytes(32).toString("base64url");
      const identity:ReturnType<typeof tableIdentity>=character.share ? tableIdentity({provider,proof},subject) : {profile:{platform:provider}};
      identity.profile.displayName ||= character.alias;
      const platform=mobilePlatform(_request.headers.get("origin")??"");
      if(provider==="web" && platform){
        identity.profile.platform=platform;
      }
      pending.set(ticket, {player,provider,subject,alias:character.alias,session:currentSession(_request),room:data.room, expires:Date.now()+30000, identity});
      return Response.json({ticket,alias:character.alias,archiveOwner:createHash("sha256").update("archive:"+player).digest("hex")});
    },
    consume(_ticket: string, _room: string) {
      const entry = pending.get(_ticket);
      pending.delete(_ticket);
      if (entry && entry.room === _room && entry.expires > Date.now()) return entry;
    },
    revoke(_provider:string,_subject:string,_session?:string){
      for(const request of issuing) if(request.provider===_provider && request.subject===_subject) request.cancelled=true;
      for(const [ticket,entry] of pending) if(entry.provider===_provider && entry.subject===_subject && (!_session || entry.session===_session)) pending.delete(ticket);
    },
    dispose() {
      clearInterval(sweep);
      pending.clear();
    },
  };
}
