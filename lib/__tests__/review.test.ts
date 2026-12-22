import {afterEach,expect,it,vi} from "vitest";
import {postAsync} from "@/server/src/api/review";

afterEach(()=>{
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("only sends bounded decision facts to the optional review provider",async()=>{
  vi.stubEnv("OWNER_PASSCODE","");
  vi.stubEnv("POKER_REVIEW_KEY","test");
  const provider=vi.fn().mockResolvedValue(Response.json({choices:[{message:{content:"Попробуйте чек."}}]}));
  vi.stubGlobal("fetch",provider);
  const send=(data:unknown)=>postAsync(new Request("http://localhost/api/review",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  }));
  expect((await send([{street:"bad"}])).status).toBe(400);
  const data=[{street:"turn",chosen:"check",coachChoice:"check",equity:0.5,potOdds:null,name:"private"}];
  expect((await send(data)).status).toBe(200);
  expect(provider.mock.calls[0][1].body).not.toContain("private");
  expect((await send(data)).status).toBe(429);
  expect(provider).toHaveBeenCalledTimes(1);
});
