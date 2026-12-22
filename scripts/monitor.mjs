import assert from "node:assert/strict";

const site = new URL(process.argv[2]);
assert.ok(site.protocol === "https:" || site.hostname === "127.0.0.1");
async function get(path) {
  const response = await fetch(new URL(path,site), {signal:AbortSignal.timeout(8000),redirect:"error"});
  assert.equal(response.status,200,path);
  return response;
}
try {
  const health = await (await get("/health")).json();
  assert.equal(health.ok,true);
  assert.match(health.revision??"",/^[a-f0-9]{64}$/,"Missing or invalid API release revision");
  if (process.env.EXPECTED_COMMIT) assert.equal(health.commit,process.env.EXPECTED_COMMIT);
  const html = await (await get("/")).text();
  assert.ok(html.includes('name="revision" content="'+health.revision+'"'),"Frontend/API revision mismatch");
  const script = html.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script,"Missing entry script");
  const asset = await get(script);
  assert.match(asset.headers.get("content-type")??"",/javascript/);
  await asset.body?.cancel();
  console.log(site.hostname,health.revision,health.connections,"connections");
} catch (error) {
  console.error(site.hostname,error.message);
  if (process.env.ALERT_WEBHOOK) {
    const hook = new URL(process.env.ALERT_WEBHOOK);
    assert.equal(hook.protocol,"https:");
    await fetch(hook,{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
      body:JSON.stringify({event:"pixel_poker_unhealthy",host:site.hostname}),signal:AbortSignal.timeout(5000)});
  }
  process.exitCode=1;
}
