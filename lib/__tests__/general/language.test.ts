import {expect,it} from "vitest";
import {resolveLanguage} from "../../language";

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
