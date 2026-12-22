import type { Database } from "../../database";
import type { GameState } from "../../../../lib/game";
import type { TableProfile } from "../../../../lib/room/protocol";
import { boards, leagueView, type LeagueState } from "../../../../lib/room/league";
import { blocked } from "../../../../lib/room/social";

export class LeaguePublisher {
  private p_visibilityRevision = -1;
  private p_boardVersion = 0;
  private p_privateProfiles = new Set<string>();
  private p_profiles = new Map<string,TableProfile>();
  private p_userCount = 0;
  private p_ranking?: ReturnType<typeof boards>;

  needsRefresh(_database: Database) {
    return this.p_visibilityRevision !== _database.visibilityRevision;
  }

  async publishAsync<Client extends { token: string; profile?: TableProfile }>(
    _state: LeagueState, _database: Database, _clients: Set<Client>, _next: number | null,
    _due: boolean, _schedule: (_at: number | null) => void,
    _send: (_client: Client, _view: ReturnType<typeof leagueView>) => void,
    _audience?: string[], _finalHand?: GameState
  ) {
    const connections = [..._clients];
    const profiles=new Map(connections.map(client=>[_state.users.get(client.token)?.id,client.profile]));
    const online=new Set(connections.map(conn=>conn.token)).size;
    const month=new Date().toISOString().slice(0,7);
    if(this.needsRefresh(_database) || this.p_userCount!==_state.users.size){
      const revision=_database.visibilityRevision;
      this.p_privateProfiles=await _database.privateProfilesAsync();
      this.p_profiles=await _database.rankedProfilesAsync();
      this.p_userCount=_state.users.size;
      this.p_visibilityRevision=revision;
      this.p_boardVersion++;
      this.p_ranking=undefined;
    }
    if(!this.p_ranking || this.p_ranking.revision!==_state.revision || this.p_ranking.month!==month){
      this.p_ranking=boards(_state,month,this.p_privateProfiles);
      _audience=undefined;
    }
    _schedule(_next);
    for(const conn of connections) {
      const token=conn.token;
      if(!token || (!_due && _audience && !_audience.includes(token))) continue;
      const view=leagueView(_state,token,online,this.p_ranking,_finalHand);
      if(!view.table){
        const social=view.social;
        const visible=new Set([...view.top,...view.season??[],...view.friends??[],
          ...social?.contacts??[],...social?.pending??[],...social?.recent??[],...social?.incoming??[]].map(row=>row.id));
        if(social?.outgoing) visible.add(social.outgoing.id);
        const opponent=view.result?.opponentId;
        if(opponent && view.me && _state.results.get(opponent)?.opponentId===view.me.id) visible.add(opponent);
        for(const id of visible){
          const profile=profiles.get(id) ?? this.p_profiles.get(id);
          if(!profile || !this.p_ranking.byId.has(id) ||
            (view.me && blocked(_state,view.me.id,id))) continue;
          const {platform,displayName,photo}=profile;
          (view.profiles??={})[id]={platform,displayName,photo};
          if(id===opponent && view.me && _state.results.get(id)?.opponentId===view.me.id) view.rivalPortrait=view.profiles[id];
        }
      }
      view.visibilityRevision=this.p_boardVersion;
      for(const seat of view.table?.seats??[]) if(seat) seat.profile=profiles.get(seat.seatId) ?? this.p_profiles.get(seat.seatId);
      if(process.env.TEST_LEAGUE==="true") view.testLeague=true;
      _send(conn,view);
    }
  }

}
