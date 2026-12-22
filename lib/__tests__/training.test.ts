import { afterEach, expect, it, vi } from "vitest";
import {useGame} from "../../store/game";
import {archiveHand,clearArchive,readArchive,selectArchiveOwner} from "../training/archive";
import {applyAction,newHand} from "../game";
import { emptyPractice, newProfile, readPractice, readProfile, recordTrainingHand, saveProfile, trainingTip } from "../training";

it("даёт одну подсказку только после повторяющихся ошибок",()=>{
  expect(trainingTip({river:{total:3,missed:2}})).toBeNull();
  expect(trainingTip({turn:{total:8,missed:2},flop:{total:4,missed:2}})?.street).toBe("flop");
  expect(trainingTip({flop:{total:20,missed:2}})).toBeNull();
});

afterEach(() => {
  selectArchiveOwner();
  vi.unstubAllGlobals();
});

it("waits for confirmation before accepting a second action and clears state on owner change",()=>{
  const state=useGame.getState();
  const send=vi.fn();
  const game=newHand(state.seats.map(seat=>({...seat,stack:200})),3);
  try{
    state.enterRoom(send);
    state.applyRoomView({game,code:"ABCDE",mySeatId:state.heroId,seats:[],started:true,
      hostSeatId:null,turnDeadline:null,nextHandAt:null,serverNow:Date.now()});
    state.humanAct({type:"call"});
    state.humanAct({type:"fold"});
    expect(send).toHaveBeenCalledTimes(1);
    state.cancelRoomAction();
    state.humanAct({type:"fold"});
    expect(send).toHaveBeenCalledTimes(2);
    state.resetOwner();
    expect(useGame.getState()).toMatchObject({room:null,game:null,history:[],decisions:[],advice:null});
  }finally{useGame.setState(state);}
});

it("таймер делает бесплатный чек один раз и игнорирует паузу и старый ход",()=>{
  const initial=useGame.getState();
  const seats=initial.seats.map(seat=>({...seat,stack:200}));
  let game=newHand(seats,4,{handNumber:7});
  for(let turn=0;turn<5;turn++) game=applyAction(game,{type:"call"});
  const step=game.history.length;
  expect(game.players[game.toAct].id).toBe(initial.heroId);
  try{
    useGame.setState({game,manualPause:true,botDelayMs:0});
    initial.expireTurn(7,step);
    useGame.setState({manualPause:false});
    initial.expireTurn(6,step);
    initial.expireTurn(7,step-1);
    expect(useGame.getState().game).toBe(game);
    initial.expireTurn(7,step);
    initial.expireTurn(7,step);
    const next=useGame.getState().game!;
    expect(next.history).toHaveLength(step+1);
    expect(next.history.at(-1)).toMatchObject({type:"check",timedOut:true,added:0});
    expect(next.street).toBe("flop");
  }finally{useGame.setState(initial);}
});

it.each([0,9])("быстрый сброс учитывает раздачу один раз после %i рук",hands=>{
  const initial=useGame.getState();
  const seats=initial.seats.map(seat=>({...seat,stack:200}));
  const game=newHand(seats,3,{handNumber:hands+1});
  vi.stubGlobal("localStorage",{getItem:()=>null,setItem:vi.fn()});
  try{
    useGame.setState({game,button:3,handNumber:hands+1,botDelayMs:0,practice:{...emptyPractice,hands}});
    initial.fastFold(game);
    initial.fastFold(game);
    const result=useGame.getState();
    expect(result.history).toHaveLength(1);
    expect(result.practice.hands).toBe(hands+1);
    expect(result.game?.handOver).toBe(hands===9);
    expect(result.handNumber).toBe(hands===9?10:2);
  }finally{useGame.setState(initial);}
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
    archiveHand("room",record);
    online.clear();
    expect(readArchive("room")).toHaveLength(1);
    entries.set("pixel-archive-owner","second");
    expect(readArchive("room")).toHaveLength(0);
    entries.delete("pixel-archive-owner");
    expect(clearArchive("room")).toBe(true);
    expect(readArchive("room")).toHaveLength(0);
    online.set("pixel-hands-v1",JSON.stringify([record]));
    expect(readArchive("room")).toHaveLength(0);
    expect(online.size).toBe(1);
    entries.set("pixel-hands-v1",JSON.stringify([record]));
    selectArchiveOwner("first");
    expect(readArchive("solo")).toHaveLength(50);
    clearArchive("solo");
    archiveHand("solo",record);
    selectArchiveOwner("second");
    expect(readArchive("solo")).toHaveLength(0);
    selectArchiveOwner("first");
    expect(readArchive("solo")).toHaveLength(1);
    selectArchiveOwner();
    expect(readArchive("solo")).toHaveLength(0);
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
