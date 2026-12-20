import type {GameState} from "../game";

export type Counts={hands:number;folds:number;entries:number;raises:number;shows:number;wins:number;steals:number};
export type Comparison={mode:"duel"|"quick";automatic:boolean;mine:Counts|null;everyone:Counts|null};

export function handCounts(game:GameState,id:string):Counts{
  let high=game.bb;
  let enters=false;
  let raises=false;
  let folds=false;
  for(const event of game.history){
    if(event.street!=="preflop") break;
    if(event.playerId===id){
      if(event.type==="fold") folds=true;
      if(event.added>0 && event.type!=="sb" && event.type!=="bb"){
        enters=true;
        if(event.to>high) raises=true;
      }
    }
    high=Math.max(high,event.to);
  }
  const showdown=game.street==="showdown";
  const shown=showdown && game.players.some(player=>player.id===id && !player.folded && !player.sittingOut);
  const main=game.results?.[0];
  const won=main?.winners.length===1 && main.winners[0]===id;
  return {hands:1,folds:Number(folds),entries:Number(enters),raises:Number(raises),shows:Number(shown),
    wins:Number(shown && won),steals:Number(!showdown && won)};
}

export function playStyle(stats:Counts,mode:Comparison["mode"]){
  if(stats.hands<50) return;
  const entry=stats.entries/stats.hands;
  const raise=stats.raises/stats.hands;
  const duel=mode==="duel";
  if(entry<(duel ? .35 : .16)) return "guard";
  if(raise>=(duel ? .45 : .25)) return "bolt";
  if(entry>=(duel ? .65 : .38)) return "fire";
  if(entry<(duel ? .5 : .23)) return "target";
  return "balance";
}
