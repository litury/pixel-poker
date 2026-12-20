import {analyse,mathDecision} from "./analysis";

export function calculate(...inputs:Parameters<typeof analyse>){
  const analysis=analyse(...inputs);
  return {...analysis,decision:mathDecision(analysis)};
}
