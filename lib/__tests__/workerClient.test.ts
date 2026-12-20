import {afterEach,expect,it,vi} from "vitest";
import {calculateAsync,cancelCalculation} from "../coach/workerClient";
import {newHand} from "../game";

const game=newHand(["Ada","Ben"].map(id=>({id,name:id,stack:200,isHuman:true})),0);

class TestWorker {
  static instances:TestWorker[]=[];
  onmessage:((event:{data:unknown})=>void)|null=null;
  terminate=vi.fn();
  postMessage=vi.fn();
  constructor(){TestWorker.instances.push(this);}
}

afterEach(()=>{
  cancelCalculation();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  TestWorker.instances=[];
});

it("reuses a finished worker and releases it after a minute of inactivity",async()=>{
  vi.useFakeTimers();
  vi.stubGlobal("Worker",TestWorker);
  const first=calculateAsync(game,0,{});
  const [worker]=TestWorker.instances;
  worker.onmessage?.({data:{equity:0.5}});
  expect(await first).toEqual({equity:0.5});
  vi.advanceTimersByTime(59_000);
  const second=calculateAsync(game,0,{});
  vi.advanceTimersByTime(2_000);
  expect(worker.terminate).not.toHaveBeenCalled();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  worker.onmessage?.({data:{equity:0.6}});
  await second;
  vi.advanceTimersByTime(60_000);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it("terminates a busy worker before calculating a new decision",async()=>{
  vi.useFakeTimers();
  vi.stubGlobal("Worker",TestWorker);
  const first=calculateAsync(game,0,{});
  const second=calculateAsync(game,0,{});
  expect(await first).toBeNull();
  expect(TestWorker.instances[0].terminate).toHaveBeenCalledOnce();
  TestWorker.instances[1].onmessage?.({data:{equity:0.7}});
  expect(await second).toEqual({equity:0.7});
});
