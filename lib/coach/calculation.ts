import {analyse,mathDecision} from "./analysis";
import {rangeGrid} from "../poker/ranges";

export function calculate(...inputs:Parameters<typeof analyse>){
  const analysis=analyse(...inputs);
  const {ranges,...result}=analysis;
  const grids=Object.fromEntries(Object.entries(ranges).map(([id,range])=>[id,Object.fromEntries(rangeGrid(range))]));
  return {...result,grids,decision:mathDecision(analysis)};
}
