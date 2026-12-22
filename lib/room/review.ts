import type {GameState} from "../game";

const actions=["sb","bb","fold","check","call","bet","raise","allin"];
export const streets=["preflop","flop","turn","river"] as const;
export interface Review {board:number[];moves:number[][]}
export function publicReview(_game:GameState):Review{
  return {board:_game.board.slice(),moves:_game.history.slice(-60).map(move=>[
    streets.findIndex(street=>street===move.street),_game.players.findIndex(player=>player.id===move.playerId),
    actions.indexOf(move.type),move.added,move.potAfter,
  ])};
}

export function parseReview(_value:string):Review|null{
  if(_value.length>4096) return null;
  try{
    const {board,moves}=JSON.parse(decodeURIComponent(_value));
    if(!Array.isArray(board) || ![0,3,4,5].includes(board.length) || new Set(board).size!==board.length ||
      board.some(card=>!Number.isInteger(card) || card<0 || card>51)) return null;
    if(!Array.isArray(moves) || !moves.length || moves.length>60 ||
      moves.some(move=>!Array.isArray(move) || move.length!==5 || move.some((part,index)=>
        !Number.isInteger(part) || part<0 || part>[3,1,7,1000,1000][index]))) return null;
    return {board,moves};
  }catch{return null;}
}
