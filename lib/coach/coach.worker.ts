import {calculate} from "./calculation";

self.onmessage=(event:MessageEvent<Parameters<typeof calculate>>)=>{
  self.postMessage(calculate(...event.data));
};
