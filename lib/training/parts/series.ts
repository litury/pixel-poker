export const SERIES_LENGTH = 10;
export const emptyPractice = {hands:0,net:0,completed:0,best:null as number|null,xp:0,accurate:0,decisions:0};
export type Practice = typeof emptyPractice;

export function updatePractice(_previous:Practice, _change:number):Practice {
  const reset=_previous.hands===SERIES_LENGTH;
  const hands=reset?1:_previous.hands+1;
  const net=reset?_change:_previous.net+_change;
  const next={...(reset?emptyPractice:_previous),hands,net,completed:_previous.completed,best:_previous.best};
  if(hands<SERIES_LENGTH) return next;
  return {...next,completed:_previous.completed+1,best:Math.max(_previous.best??net,net)};
}
