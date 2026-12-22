import {afterEach,expect,it,vi} from "vitest";
import {emptyPractice,newProfile,readPractice,readProfile,savePractice} from "@/lib/training";
import {syncTrainingAsync} from "./trainingSync";

afterEach(()=>vi.unstubAllGlobals());

it("quarantines corrupted queues without dropping separately journaled hands",async()=>{
  const entries=new Map<string,string>();
  const event={id:crypto.randomUUID(),day:"2026-01-03",net:2,category:0,decisions:[]};
  entries.set("pixel-training-sync","{broken");
  entries.set("pixel-training-sync:pending:local:"+event.id,JSON.stringify({event,at:1}));
  vi.stubGlobal("localStorage",{get length(){return entries.size;},key:(index:number)=>[...entries.keys()][index],
    getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>entries.set(key,value),
    removeItem:(key:string)=>entries.delete(key)});
  vi.stubGlobal("window",new EventTarget());
  const send=vi.fn().mockResolvedValueOnce(Response.json({pixelId:"same"}))
    .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json({pixelId:"same"}))
    .mockResolvedValueOnce(Response.json({profile:{...newProfile(),hands:1},series:{...emptyPractice,hands:1}}));
  vi.stubGlobal("fetch",send);
  await expect(syncTrainingAsync()).rejects.toThrow("offline");
  expect([...entries.values()]).toContain("{broken");
  expect(await syncTrainingAsync()).toBe("synced");
  expect(JSON.parse(send.mock.calls[3][1].body).events).toEqual([event]);
  expect(JSON.parse(entries.get("pixel-training-sync")!).events).toEqual([]);
});

it("replaces the full local series only after all pending hands are confirmed",async()=>{
  const entries=new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(key:string)=>entries.get(key)??null,
    setItem:(key:string,value:string)=>entries.set(key,value),removeItem:(key:string)=>entries.delete(key)});
  vi.stubGlobal("window",new EventTarget());
  entries.set("pixel-training-sync",JSON.stringify({pixelId:"same",events:[]}));
  savePractice({...emptyPractice,hands:3,net:6});
  const series={...emptyPractice,hands:10,net:20,best:20,completed:1,xp:75};
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json({pixelId:"same"}))
    .mockResolvedValueOnce(Response.json({profile:{...newProfile(),hands:10,xp:75},series})));
  expect(await syncTrainingAsync(true)).toBe("synced");
  expect(readPractice()).toEqual(series);
  expect(readProfile().hands).toBe(10);
});
