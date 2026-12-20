import { afterEach, expect, it, vi } from "vitest";
import {useGame} from "../../store/game";
import {archiveHand,clearArchive,readArchive} from "../training/archive";
import {applyAction,newHand} from "../game";
import { emptyPractice, newProfile, readPractice, readProfile, recordTrainingHand, saveProfile, trainingTip } from "../training";

it("даёт одну подсказку только после повторяющихся ошибок",()=>{
  expect(trainingTip({river:{total:3,missed:2}})).toBeNull();
  expect(trainingTip({turn:{total:8,missed:2},flop:{total:4,missed:2}})?.street).toBe("flop");
  expect(trainingTip({flop:{total:20,missed:2}})).toBeNull();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("после пропуска десятой раздачи показывает итог до начала новой серии",()=>{
  const entries=new Map<string,string>();
  vi.stubGlobal("localStorage",{
    removeItem:(key:string)=>entries.delete(key),
    getItem:(key:string)=>entries.get(key)??null,
    setItem:(key:string,value:string)=>entries.set(key,value),
  });
  const online=new Map<string,string>();
  vi.stubGlobal("sessionStorage",{
    removeItem:(key:string)=>online.delete(key),
    getItem:(key:string)=>online.get(key)??null,
    setItem:(key:string,value:string)=>online.set(key,value),
  });
  const initial=useGame.getState();
  const seats=initial.seats.map(seat=>({...seat,stack:200}));
  const game=applyAction(newHand(seats,3,{handNumber:10}),{type:"fold"});
  try {
    useGame.setState({game,handNumber:10,practice:{...emptyPractice,hands:9,net:17}});
    initial.skipFoldedHand();
    initial.skipFoldedHand();
    expect(useGame.getState().game?.handOver).toBe(true);
    expect(useGame.getState().practice).toMatchObject({hands:10,net:17,best:17,completed:1});
    expect(useGame.getState().history).toHaveLength(1);
    const [record]=useGame.getState().history;
    expect(readArchive("solo")).toHaveLength(1);
    for(let hand=11;hand<=60;hand++) archiveHand("solo",{...record,hand});
    expect(readArchive("solo")).toHaveLength(50);
    expect(readArchive("solo")[0].hand).toBe(11);
    expect(readArchive("room")).toEqual([]);
    archiveHand("room",record);
    online.clear();
    expect(readArchive("room")).toHaveLength(1);
    entries.set("pixel-archive-owner","second");
    expect(readArchive("room")).toHaveLength(0);
    entries.delete("pixel-archive-owner");
    expect(clearArchive("room")).toBe(true);
    expect(readArchive("room")).toHaveLength(0);
    online.set("pixel-hands-v1",JSON.stringify([record]));
    expect(readArchive("room")).toHaveLength(1);
    expect(online.size).toBe(0);
    expect(readArchive("solo")).toHaveLength(50);
  } finally {
    useGame.setState(initial);
  }
});

it("автоход не меняет серию и не приносит награды",()=>{
  const setItem=vi.fn();
  vi.stubGlobal("localStorage",{getItem:()=>null,setItem});
  const practice={...emptyPractice,hands:9};
  const result=recordTrainingHand(practice,{net:200,category:4,decisions:[{street:"flop",grade:"Best",automatic:true}]});
  expect(result).toEqual({practice,reward:""});
  expect(setItem).not.toHaveBeenCalled();
});

it("считает опыт и решения только в пределах ручной серии",()=>{
  vi.stubGlobal("localStorage",undefined);
  const moves=[{street:"flop",grade:"Best" as const},{street:"turn",grade:"Mistake" as const}];
  const result=recordTrainingHand(emptyPractice,{net:0,category:0,decisions:moves});
  expect(result.practice).toMatchObject({decisions:2,accurate:1,xp:5});
});

it("сохраняет серию и награду за один и тот же результат", () => {
  const entries = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (_key: string) => entries.get(_key) ?? null,
    setItem: (_key: string, _value: string) => entries.set(_key, _value),
  });
  saveProfile({ ...newProfile(), xp: 15 });
  const result = recordTrainingHand(emptyPractice, { net: 3, category: 4, decisions: [] });
  expect(result.reward).toBe("Новый аватар · +10 XP");
  expect(readPractice()).toEqual(result.practice);
  expect(readProfile()).toMatchObject({ xp: 25, earned: [0, 1], hands: 1, net: 3 });
});

it("завершает серию, даже если браузер запрещает хранение", () => {
  vi.stubGlobal("localStorage", undefined);
  const result = recordTrainingHand({ ...emptyPractice, hands: 9, net: 12 }, {
    net: -2, category: -1, decisions: [],
  });
  expect(result.practice).toMatchObject({ hands: 10, net: 10, best: 10, completed: 1 });
  expect(result.reward).toContain("Серия в плюсе");
});
