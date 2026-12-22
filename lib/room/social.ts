import type {LeagueState,Rank} from "./league";

export type SocialAction="request"|"remove"|"block"|"unblock"|"privacy"|"challenge"|"decline"|"accept";
export type SocialMessage={type:"social";action:SocialAction;id:string};
export interface Meeting {id:string;wins:number;losses:number;ties:number}
export interface Network {
  contacts:string[];
  pending:string[];
  blocked:string[];
  hidden:boolean;
  recent:Meeting[];
  form:number[];
}
export interface SocialView {
  contacts:Rank[];
  pending:Rank[];
  sent:string[];
  blocked:Pick<Rank,"id"|"name">[];
  recent:(Rank & {meeting:Meeting})[];
  incoming:Rank[];
  outgoing?:Rank;
  available:string[];
  rematchReady:boolean;
  hidden:boolean;
}
function network(_state:LeagueState,_id:string){
  let value=_state.network.get(_id);
  if(!value){
    value={contacts:[],pending:[],blocked:[],hidden:false,recent:[],form:[]};
    _state.network.set(_id,value);
  }
  return value;
}
export function blocked(_state:LeagueState,_first:string,_second:string){
  return _state.network.get(_first)?.blocked.includes(_second) || _state.network.get(_second)?.blocked.includes(_first);
}
export function recordMeeting(_state:LeagueState,_id:string,_other:string,_score:number){
  const info=network(_state,_id);
  const match=info.recent.find(item=>item.id===_other)??{id:_other,wins:0,losses:0,ties:0};
  if(_score===1) match.wins++;
  else if(_score===0) match.losses++;
  else match.ties++;
  info.recent=[match,...info.recent.filter(item=>item.id!==_other)].slice(0,30);
  info.form=[_score,...info.form].slice(0,5);
}
export function clearChallenges(_state:LeagueState,_id:string){
  for(const [sender,invite] of _state.invites) if(sender===_id || invite.to===_id) _state.invites.delete(sender);
}
function remove(_list:string[],_id:string){
  const index=_list.indexOf(_id);
  if(index>=0) _list.splice(index,1);
}
export function socialAction(_state:LeagueState,_token:string,_message:SocialMessage,_now:number){
  const player=_state.users.get(_token);
  const target=[..._state.users.entries()].find(([,entry])=>entry.id===_message.id);
  if(!player || !target) throw new Error("Нет игрока");
  const [otherToken,other]=target;
  const self=network(_state,player.id);
  if(_message.action==="privacy" && player===other){
    self.hidden=!self.hidden;
    if(self.hidden){
      clearChallenges(_state,player.id);
      self.pending=[];
    }
    return;
  }
  if(player===other) throw new Error("Нужен соперник");
  const peer=network(_state,other.id);
  if(_message.action==="unblock") return remove(self.blocked,other.id);
  if(_message.action==="block" || _message.action==="remove"){
    if(_message.action==="block"){
      if(!self.blocked.includes(other.id)) self.blocked.push(other.id);
      remove(_state.follows?.get(player.id)??[],other.id);
      remove(_state.follows?.get(other.id)??[],player.id);
    }
    for(const [owner,id] of [[self,other.id],[peer,player.id]] as const){
      remove(owner.contacts,id);
      remove(owner.pending,id);
    }
    if(_state.invites.get(player.id)?.to===other.id) _state.invites.delete(player.id);
    if(_state.invites.get(other.id)?.to===player.id) _state.invites.delete(other.id);
    return;
  }
  if(blocked(_state,player.id,other.id)) throw new Error("Недоступно");
  if(_message.action==="request"){
    if(self.contacts.includes(other.id)) return;
    if(peer.hidden || self.contacts.length>=50 || peer.contacts.length>=50) throw new Error("Недоступно");
    if(self.pending.includes(other.id)){
      remove(self.pending,other.id);
      self.contacts.push(other.id);
      peer.contacts.push(player.id);
    }else if(!peer.pending.includes(player.id)){
      if(peer.pending.length>=30) throw new Error("Слишком много заявок");
      peer.pending.push(player.id);
    }
    return;
  }
  const invitation=_state.invites.get(other.id);
  if(_message.action==="decline"){
    if(invitation?.to===player.id) _state.invites.delete(other.id);
    if(_state.invites.get(player.id)?.to===other.id) _state.invites.delete(player.id);
    return;
  }
  if(peer.hidden || self.hidden || !_state.connected.has(otherToken) || _state.matches.has(other.id)
    || _state.waiting.has(_token) || _state.waiting.has(otherToken)) throw new Error("Игрок недоступен");
  if(_message.action==="challenge" && (self.contacts.includes(other.id) || _state.results.get(player.id)?.opponentId===other.id)){
    if((_state.cooldown.get(player.id)??0)>_now) throw new Error("Подождите");
    _state.cooldown.set(player.id,_now+15000);
    _state.invites.set(player.id,{to:other.id,until:_now+60000});
    return;
  }
  if(_message.action==="accept" && invitation?.to===player.id && invitation.until>_now) return otherToken;
  throw new Error("Приглашение недоступно");
}

export function socialView(_state:LeagueState,_user:Rank,_byId:Map<string,Rank>,_now:number):SocialView{
  const self=network(_state,_user.id);
  const lookup=(_ids:string[])=>_ids.flatMap(id=>_byId.get(id)??[]);
  const incoming:string[]=[];
  let outgoing:Rank|undefined;
  for(const [sender,invite] of _state.invites){
    if(invite.until<=_now) continue;
    if(invite.to===_user.id) incoming.push(sender);
    if(sender===_user.id) outgoing=_byId.get(invite.to);
  }
  const rival=_state.results.get(_user.id)?.opponentId;
  let rematchReady=false;
  const available=[..._state.connected].flatMap(token=>{
    const id=_state.users.get(token)?.id;
    if(!id || !_byId.has(id) || _state.network.get(id)?.hidden || _state.matches.has(id) || _state.waiting.has(token) || blocked(_state,_user.id,id)) return [];
    if(id===rival && !self.hidden && !outgoing && !incoming.length && (_state.cooldown.get(_user.id)??0)<=_now) rematchReady=true;
    return self.contacts.includes(id)?[id]:[];
  });
  const sent=[..._state.network].flatMap(([id,entry])=>entry.pending.includes(_user.id)?[id]:[]);
  return {sent,rematchReady,contacts:lookup(self.contacts).sort((left,right)=>right.rating-left.rating),pending:lookup(self.pending),
    blocked:self.blocked.map(id=>({id,name:_byId.get(id)?.name??"#"+id.slice(0,6)})),
    hidden:self.hidden,available,incoming:lookup(incoming),outgoing,
    recent:self.recent.flatMap(entry=>{
      const player=_byId.get(entry.id);
      return player && !blocked(_state,_user.id,entry.id)?[{...player,meeting:entry}]:[];
    })};
}
