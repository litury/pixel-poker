import type {Pool,PoolClient} from "pg";
import type {Comparison,Counts} from "../../../lib/room/playStats";

export type Sample={player:string;automatic:boolean;counts:Counts};

export async function saveCountsAsync(_client:PoolClient,_mode:Comparison["mode"],_sample:Sample){
  const {player,automatic,counts}=_sample;
  const {folds,entries,raises,shows,wins,steals}=counts;
  await _client.query(`INSERT INTO poker_play_stats AS stats
    (player,mode,automatic,hands,folds,entries,raises,shows,wins,steals)
    VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(player,mode,automatic) DO UPDATE SET hands=stats.hands+1,
      folds=stats.folds+excluded.folds,entries=stats.entries+excluded.entries,
      raises=stats.raises+excluded.raises,shows=stats.shows+excluded.shows,
      wins=stats.wins+excluded.wins,steals=stats.steals+excluded.steals`,
    [player,_mode,automatic,folds,entries,raises,shows,wins,steals]);
}

export async function comparisonsAsync(_pool:Pool,_player?:string){
  const {rows}=await _pool.query<Counts & {mode:Comparison["mode"];automatic:boolean;personal:boolean}>(`
    SELECT mode,automatic,grouping(player)=0 AS personal,
      sum(hands)::int hands,sum(folds)::int folds,sum(entries)::int entries,sum(raises)::int raises,
      sum(shows)::int shows,sum(wins)::int wins,sum(steals)::int steals
    FROM poker_play_stats GROUP BY GROUPING SETS ((mode,automatic),(mode,automatic,player))
    HAVING (grouping(player)=0 AND player=$1) OR
      (grouping(player)=1 AND count(*)>=10 AND sum(hands)>=200)`,[_player]);
  const data:Comparison[]=[];
  for(const {mode,automatic,personal,...counts} of rows){
    let item=data.find(row=>row.mode===mode && row.automatic===automatic);
    if(!item){
      item={mode,automatic,mine:null,everyone:null};
      data.push(item);
    }
    item[personal?"mine":"everyone"]=counts;
  }
  return data;
}
