export const SERIES_LENGTH = 10;
export const emptyPractice = {hands:0,net:0,completed:0,best:null as number|null};
export type Practice = typeof emptyPractice;

export function updatePractice(previous:Practice, change:number):Practice {
  const reset=previous.hands===SERIES_LENGTH;
  const hands=reset?1:previous.hands+1;
  const net=reset?change:previous.net+change;
  if(hands<SERIES_LENGTH) return {...previous,hands,net};
  return {hands,net,completed:previous.completed+1,best:Math.max(previous.best??net,net)};
}
