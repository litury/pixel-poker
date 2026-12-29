import {expect,it} from "vitest";
import {resolveLanguage} from "../../language";
import {lobby} from "@/client/lobbyMessages";
import {screen} from "@/client/screenMessages";
import {guide} from "@/app/guideMessages";
import {playersMessages} from "@/app/league/playersMessages";
import {profileMessages} from "@/app/profile/profileMessages";
import {reviewMessages} from "@/components/table/review/reviewMessages";

it("keeps the same nonempty keys in both languages",()=>{
  for(const catalog of [lobby,screen,guide,playersMessages,profileMessages,reviewMessages]){
    expect(Object.keys(catalog.en).sort()).toEqual(Object.keys(catalog.ru).sort());
    for(const value of Object.values(catalog.en)){
      expect(value.trim()).not.toBe("");
      expect(value).not.toMatch(/\p{Script=Cyrillic}/u);
    }
    for(const value of Object.values(catalog.ru)) expect(value.trim()).not.toBe("");
  }
});

it("keeps explicit choices ahead of platform and browser",()=>{
  expect(resolveLanguage("ru","en",["en-US"])).toBe("ru");
  expect(resolveLanguage("en","ru",["ru-RU"])).toBe("en");
});

it("prefers supported platform languages, then browser preferences",()=>{
  expect(resolveLanguage("auto","RU_ru",["en-US"])).toBe("ru");
  expect(resolveLanguage("auto","en-GB",["ru"])).toBe("en");
  expect(resolveLanguage("auto","fr",["es","ru-RU","en"])).toBe("ru");
  expect(resolveLanguage("auto",undefined,["ja"])).toBe("en");
});
