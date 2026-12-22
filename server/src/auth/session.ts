import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { rememberSubject, verifyLogin } from "./index";

const hash = (_text:string) => createHash("sha256").update(_text).digest("hex");

export async function platformSessionAsync(_pool:Pool,_request:Request) {
  const login=await _request.clone().json();
  if(!["telegram","vk"].includes(login?.provider) || typeof login.proof!=="string" || login.proof.length>16384) return;
  const provider=login.provider;
  const name="pixel_"+provider;
  const cookie=_request.headers.get("cookie")?.split(";").map(value=>value.trim()).find(value=>value.startsWith(name+"="))?.slice(name.length+1);
  const proof=hash(login.proof);
  if(cookie && /^[a-f0-9]{64}$/.test(cookie)){
    const {rows:[session]}=await _pool.query(`SELECT subject FROM poker_sessions
      WHERE token_hash=$1 AND provider=$2 AND proof_hash=$3 AND expires>now()`,[hash(cookie),provider,proof]);
    if(session){
      rememberSubject(_request,session.subject,hash(cookie));
      return;
    }
  }
  const subject=verifyLogin(login);
  if(!subject) return;
  const token=randomBytes(32).toString("hex");
  const client=await _pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",[provider+":"+subject]);
    await client.query(`DELETE FROM poker_sessions WHERE token_hash IN (
      SELECT token_hash FROM poker_sessions WHERE provider=$1 AND subject=$2
      ORDER BY expires DESC OFFSET 7)`,[provider,subject]);
    await client.query("INSERT INTO poker_sessions(token_hash,proof_hash,provider,subject) VALUES($1,$2,$3,$4)",
      [hash(token),proof,provider,subject]);
    await client.query("COMMIT");
  } catch(error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  rememberSubject(_request,subject,hash(token));
  const flags=process.env.NODE_ENV==="production" ? "Secure; SameSite=None; Partitioned" : "SameSite=Lax";
  return name+"="+token+"; HttpOnly; Path=/api; Max-Age=43200; "+flags;
}
