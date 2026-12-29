import {expect, it} from "vitest";
import {gameVersion, newerVersion, protocolVersion, validVersion} from "../../version";
import {compatible} from "../../../server/src/api/versions";
import {counters} from "../../../server/src/api/metrics";

it("compares numeric versions without treating a rollback as an update",()=>{
  expect(validVersion(gameVersion)).toBe(true);
  expect(newerVersion("1.10.0","1.9.9")).toBe(true);
  expect(newerVersion("1.2.3","1.2.3")).toBe(false);
  expect(newerVersion("1.2.9","1.3.0")).toBe(false);
  expect(newerVersion(null)).toBe(false);
  expect(newerVersion("1.0.1-dev")).toBe(false);
});

it("allows legacy installs, but not unsupported wire formats",()=>{
  expect(compatible(undefined,undefined)).toBe(true);
  expect(compatible(1,"1.0.0")).toBe(true);
  expect(compatible(protocolVersion,gameVersion)).toBe(true);
  expect(compatible(protocolVersion+1,gameVersion)).toBe(false);
  expect(compatible(null,gameVersion)).toBe(false);
  expect(compatible(1,"0.9.9")).toBe(false);
  expect(compatible(1,"1.0")).toBe(false);
});

it("bounds version buckets and rejects identifiers",async()=>{
  const events:string[]=[];
  const save=counters(async (_platform,event)=>{events.push(event);});
  const post=(version?:string,event="visit")=>save(new Request("https://example.org/api/counters",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform:"android",event,version})
  }));
  expect((await post("player@example.org")).status).toBe(400);
  expect((await post(gameVersion,"first_action")).status).toBe(400);
  await post();
  await post(gameVersion);
  await post("999.999.999");
  expect(events).toEqual(["visit","version_legacy","visit","version_"+gameVersion,"visit","version_other"]);
  events.length=0;
  await post(gameVersion,"coach_error");
  await post("999.999.999","client_error");
  expect((await post("player@example.org","client_error")).status).toBe(400);
  expect(events).toEqual(["coach_error","coach_error_"+gameVersion,"client_error","client_error_other"]);
});
