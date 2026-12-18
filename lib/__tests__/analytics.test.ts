import {afterEach,expect,it,vi} from "vitest";

afterEach(()=>{
  vi.unstubAllGlobals();
  vi.resetModules();
});

function browser(dnt=false){
  const fetch=vi.fn().mockResolvedValue({});
  const storage={getItem:vi.fn(),setItem:vi.fn(),removeItem:vi.fn()};
  vi.stubGlobal("window",{});
  vi.stubGlobal("navigator",{doNotTrack:dnt?"1":"0"});
  vi.stubGlobal("localStorage",storage);
  vi.stubGlobal("fetch",fetch);
  return {fetch,storage};
}

it("counts a launch once without creating a visitor, including when enabling retention later",async()=>{
  const {fetch,storage}=browser();
  const {track}=await import("../analytics");
  track("visit");
  track("visit");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe("/api/counters");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({event:"visit",platform:"web"});
  expect(storage.setItem).not.toHaveBeenCalled();
  storage.getItem.mockImplementation(key=>key==="pixel-settings"?'{"analytics":true}':null);
  track("visit");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe("/api/metrics");
});

it("respects Do Not Track for both endpoints",async()=>{
  const {fetch,storage}=browser(true);
  storage.getItem.mockReturnValue('{"analytics":true}');
  const {track,count}=await import("../analytics");
  track("visit");
  count("voice_on");
  expect(fetch).not.toHaveBeenCalled();
});

it("rounds time and never sends the saved browser ID to counters",async()=>{
  const {fetch,storage}=browser();
  storage.getItem.mockImplementation(key=>key==="pixel-metrics"?"existing":null);
  const {track}=await import("../analytics");
  track("first_action",1842);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({event:"first_action",platform:"web",elapsed:2000});
  expect(fetch.mock.calls[0][1]).toMatchObject({credentials:"omit",referrerPolicy:"no-referrer"});
});
