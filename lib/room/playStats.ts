import type {GameState} from "../game";

export type Counts={hands:number;folds:number;entries:number;raises:number;shows:number;wins:number;steals:number};
export type Comparison={mode:"duel"|"quick";automatic:boolean;mine:Counts|null;everyone:Counts|null};

export function handCounts(_game:GameState,_id:string):Counts{
  let high=_game.bb;
  let enters=false;
  let raises=false;
  let folds=false;
  for(const event of _game.history){
    if(event.street!=="preflop") break;
    if(event.playerId===_id){
      if(event.type==="fold") folds=true;
      if(event.added>0 && event.type!=="sb" && event.type!=="bb"){
        enters=true;
        if(event.to>high) raises=true;
      }
    }
    high=Math.max(high,event.to);
  }
  const showdown=_game.street==="showdown";
  const shown=showdown && _game.players.some(player=>player.id===_id && !player.folded && !player.sittingOut);
  const won=_game.results?.some(pot=>pot.winners.includes(_id))??false;
  return {hands:1,folds:Number(folds),entries:Number(enters),raises:Number(raises),shows:Number(shown),
    wins:Number(shown && won),steals:Number(!showdown && won)};
}

export function playStyle(_stats:Counts,_mode:Comparison["mode"]){
  if(_stats.hands<50) return;
  const entry=_stats.entries/_stats.hands;
  const raise=_stats.raises/_stats.hands;
  const duel=_mode==="duel";
  if(entry<(duel ? .35 : .16)) return "guard";
  if(raise>=(duel ? .45 : .25)) return "bolt";
  if(entry>=(duel ? .65 : .38)) return "fire";
  if(entry<(duel ? .5 : .23)) return "target";
  return "balance";
}
