import {afterEach,expect,it,vi} from "vitest";
import {gameVersion} from "../../version";

afterEach(()=>{
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each(["stickers","ad_01","room_ABCDE","private_id"])("limits Telegram launch and first move counters: %s",async source=>{
  const {fetch}=browser();
  vi.stubEnv("VITE_GAME_PLATFORM","telegram");
  vi.stubGlobal("window",{location:{search:"?tgWebAppStartParam="+source}});
  const {track,campaignMove}=await import("../../analytics");
  track("visit");
  track("visit");
  campaignMove();
  campaignMove();
  const events=fetch.mock.calls.map(call=>JSON.parse(call[1].body).event);
  expect(events).toEqual(["stickers","ad_01"].includes(source)?["launch_"+source,"visit","move_"+source]:["visit"]);
});

it.each(["vk_button","vk_post","vk_clip","channel","vk_user_123"])("counts only tagged web launches and one move: %s",async source=>{
  const {fetch}=browser();
  vi.stubEnv("VITE_GAME_PLATFORM","web");
  vi.stubGlobal("window",{location:{search:"?src="+source}});
  const {track,campaignMove}=await import("../../analytics");
  track("visit");
  track("visit");
  campaignMove();
  campaignMove();
  const events=fetch.mock.calls.map(call=>JSON.parse(call[1].body).event);
  expect(events).toEqual(["vk_button","vk_post","vk_clip"].includes(source)?["launch_"+source,"visit","move_"+source]:["visit"]);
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

it("counts a launch once without creating a visitor, even with legacy retention settings",async()=>{
  const {fetch,storage}=browser();
  const {track}=await import("../../analytics");
  track("visit");
  track("visit");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe("/api/counters");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({event:"visit",platform:"web",version:gameVersion});
  expect(storage.setItem).not.toHaveBeenCalled();
  storage.getItem.mockImplementation(key=>key==="pixel-settings"?'{"analytics":true}':null);
  track("visit");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("respects Do Not Track for both endpoints",async()=>{
  const {fetch,storage}=browser(true);
  storage.getItem.mockReturnValue('{"analytics":true}');
  const {track,count}=await import("../../analytics");
  track("visit");
  count("voice_on");
  expect(fetch).not.toHaveBeenCalled();
});

it("rounds time and never sends the saved browser ID to counters",async()=>{
  const {fetch,storage}=browser();
  storage.getItem.mockImplementation(key=>key==="pixel-metrics"?"existing":null);
  const {track}=await import("../../analytics");
  track("first_action",1842);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({event:"first_action",platform:"web",elapsed:2000});
  expect(fetch.mock.calls[0][1]).toMatchObject({credentials:"omit",referrerPolicy:"no-referrer"});
});
