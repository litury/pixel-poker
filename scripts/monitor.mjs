import assert from "node:assert/strict";
import {request} from "node:https";
import {randomBytes} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";

const site = new URL(process.argv[2]);
const started=Date.now();
const state=process.env.STATE_DIR && process.env.STATE_DIR+"/"+site.hostname;
async function report(ok) {
  const previous=state?Number(await readFile(state,"utf8").catch(()=>"0")):0;
  const failures=ok?0:previous+1;
  const threshold=state?2:1;
  if(ok?previous>=threshold:failures===threshold){
    const event=ok?"pixel_poker_recovered":"pixel_poker_unhealthy";
    console.log(event,site.hostname);
    if(process.env.ALERT_BOT_TOKEN && process.env.ALERT_CHAT_ID){
      const text=(ok?"🟢 Игра снова доступна: ":"🔴 Две проверки подряд не прошли: ")+site.hostname;
      const response=await fetch("https://api.telegram.org/bot"+process.env.ALERT_BOT_TOKEN+"/sendMessage",{
        method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",signal:AbortSignal.timeout(5000),
        body:JSON.stringify({chat_id:process.env.ALERT_CHAT_ID,text})
      }).catch(()=>null);
      assert.ok(response?.ok,"Telegram alert delivery failed");
    }
    if(process.env.ALERT_WEBHOOK){
      const hook=new URL(process.env.ALERT_WEBHOOK);
      assert.equal(hook.protocol,"https:");
      const response=await fetch(hook,{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
        body:JSON.stringify({event,host:site.hostname}),signal:AbortSignal.timeout(5000)});
      assert.ok(response.ok,"Alert delivery failed");
    }
  }
  if(state) await writeFile(state,String(failures));
}
async function checkSocket() {
  const status=await new Promise((resolve,reject)=>{
    const probe=request(new URL("/ws/ABCDE?ticket=healthcheck",site),{
      agent:false,signal:AbortSignal.timeout(8000),headers:{Origin:site.origin,Connection:"Upgrade",Upgrade:"websocket",
        "Sec-WebSocket-Version":"13","Sec-WebSocket-Key":randomBytes(16).toString("base64")}
    },response=>{
      response.resume();
      const expiry=Date.parse(response.socket.getPeerCertificate().valid_to);
      if(expiry<Date.now()+7*86400000) reject(new Error("TLS expires within seven days"));
      resolve(response.statusCode);
    });
    probe.on("upgrade",(_response,socket)=>{socket.destroy();reject(new Error("Invalid ticket accepted"));});
    probe.on("error",reject);
    probe.end();
  });
  assert.equal(status,401,"Unexpected WebSocket handshake response");
}
assert.ok(site.protocol === "https:" || site.hostname === "127.0.0.1");
async function get(path) {
  const response = await fetch(new URL(path,site), {signal:AbortSignal.timeout(8000),redirect:"error"});
  assert.equal(response.status,200,path);
  return response;
}
try {
  const health = await (await get("/health")).json();
  assert.equal(health.ok,true);
  assert.ok(!health.draining,"API draining");
  if(process.env.EXPECTED_REVISION) assert.equal(health.revision,process.env.EXPECTED_REVISION);
  assert.match(health.revision??"",/^[a-f0-9]{64}$/,"Missing or invalid API release revision");
  if (process.env.EXPECTED_COMMIT) assert.equal(health.commit,process.env.EXPECTED_COMMIT);
  const page=await get("/");
  const html = await page.text();
  const platform=process.env.EXPECTED_PLATFORM;
  if(platform==="vk" && site.protocol==="https:"){
    const policy=page.headers.get("content-security-policy")??"";
    assert.match(policy,/frame-ancestors [^;]*https:\/\/vk\.com\b/,"VK frame policy missing");
    assert.equal(page.headers.get("referrer-policy"),"no-referrer");
  }
  if(platform) assert.ok(html.includes('name="platform" content="'+platform+'"'),"Wrong platform");
  if(health.commit) assert.ok(html.includes('name="commit" content="'+health.commit+'"'),"Wrong frontend SHA");
  assert.ok(html.includes('name="revision" content="'+health.revision+'"'),"Frontend/API revision mismatch");
  const script = html.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script,"Missing entry script");
  const asset = await get(script);
  assert.match(asset.headers.get("content-type")??"",/javascript/);
  await asset.body?.cancel();
  if(site.protocol==="https:") await checkSocket();
  console.log(site.hostname,health.revision,health.connections,"connections",Date.now()-started,"ms");
} catch (error) {
  console.error(site.hostname,error.message);
  process.exitCode=1;
}
await report(!process.exitCode);
