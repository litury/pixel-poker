import {expect,it} from "vitest";
import {cards} from "@/lib/poker/cards";
import {combinationOf,improvement} from "./feedback";

it("marks made cards without kickers",()=>{
  expect(combinationOf(cards("As 3c 3d 8h Kc")).marked).toEqual(cards("3c 3d"));
  expect(combinationOf(cards("As 3c 3d 8h 8s")).marked).toEqual(cards("3c 3d 8h 8s"));
  expect(combinationOf(cards("As 3c 3d 3h 3s")).marked).toHaveLength(4);
});

it("distinguishes a royal flush from other straight flushes",()=>{
  expect(combinationOf(cards("9s Ts Js Qs Ks As 2d")).name).toBe("Роял-флеш");
  expect(combinationOf(cards("As 2s 3s 4s 5s")).name).toBe("Стрит-флеш");
});

it("only reacts to a new personal category",()=>{
  expect(improvement(cards("As Ad"),cards("3h 6h Kc"))).toBeNull();
  expect(improvement(cards("As Ad"),cards("3h 6h Kc Ah"))?.name).toBe("Тройка");
  expect(improvement(cards("As Ad"),cards("3h 6h Kc Ah 8h"))).toBeNull();
  expect(improvement(cards("As Kc"),cards("3h 6h 6c"))).toBeNull();
  expect(improvement(cards("As Kc"),cards("3h 6h 7c 4s 5d"))).toBeNull();
  expect(improvement([-1,-1],cards("3h 6h 7c"))).toBeNull();
});
