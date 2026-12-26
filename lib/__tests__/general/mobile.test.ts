import {afterEach,expect,it,vi} from "vitest";
import {apiUrl,archivePlatform,gamePlatform,publicOrigin} from "../../platform";

afterEach(()=>{
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([["https:","android"],["capacitor:","ios"]])("runs %s with a guest identity and public links",(protocol,platform)=>{
  vi.stubEnv("VITE_GAME_PLATFORM","mobile");
  vi.stubGlobal("location",{protocol,host:"app.pixelpoker.localhost"});
  expect(gamePlatform()).toBe(platform);
  expect(archivePlatform()).toBe("web");
  expect(publicOrigin()).toBe("https://pixelpoker.online");
  expect(apiUrl("/api/ticket")).toBe("https://pixelpoker.online/api/ticket");
  expect(apiUrl("/pixel/chip.webp")).toBe("/pixel/chip.webp");
});
