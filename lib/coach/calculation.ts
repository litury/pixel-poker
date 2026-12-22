import {analyse,mathDecision} from "./analysis";

export function calculate(..._inputs:Parameters<typeof analyse>){
  const analysis=analyse(..._inputs);
  return {...analysis,decision:mathDecision(analysis)};
}
