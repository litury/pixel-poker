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
function network(state:LeagueState,id:string){
  let value=state.network.get(id);
  if(!value){
    value={contacts:[],pending:[],blocked:[],hidden:false,recent:[],form:[]};
    state.network.set(id,value);
  }
  return value;
}
export function blocked(state:LeagueState,first:string,second:string){
  return state.network.get(first)?.blocked.includes(second) || state.network.get(second)?.blocked.includes(first);
}
export function recordMeeting(state:LeagueState,id:string,other:string,score:number){
  const info=network(state,id);
  const match=info.recent.find(item=>item.id===other)??{id:other,wins:0,losses:0,ties:0};
  if(score===1) match.wins++;
  else if(score===0) match.losses++;
  else match.ties++;
  info.recent=[match,...info.recent.filter(item=>item.id!==other)].slice(0,30);
  info.form=[score,...info.form].slice(0,5);
}
export function clearChallenges(state:LeagueState,id:string){
  for(const [sender,invite] of state.invites) if(sender===id || invite.to===id) state.invites.delete(sender);
}
function remove(list:string[],id:string){
  const index=list.indexOf(id);
  if(index>=0) list.splice(index,1);
}
export function socialAction(state:LeagueState,token:string,message:SocialMessage,now:number){
  const player=state.users.get(token);
  const target=[...state.users.entries()].find(([,entry])=>entry.id===message.id);
  if(!player || !target) throw new Error("Нет игрока");
  const [otherToken,other]=target;
  const self=network(state,player.id);
  if(message.action==="privacy" && player===other){
    self.hidden=!self.hidden;
    if(self.hidden){
      clearChallenges(state,player.id);
      self.pending=[];
    }
    return;
  }
  if(player===other) throw new Error("Нужен соперник");
  const peer=network(state,other.id);
  if(message.action==="unblock") return remove(self.blocked,other.id);
  if(message.action==="block" || message.action==="remove"){
    if(message.action==="block"){
      if(!self.blocked.includes(other.id)) self.blocked.push(other.id);
      remove(state.follows?.get(player.id)??[],other.id);
      remove(state.follows?.get(other.id)??[],player.id);
    }
    for(const [owner,id] of [[self,other.id],[peer,player.id]] as const){
      remove(owner.contacts,id);
      remove(owner.pending,id);
    }
    if(state.invites.get(player.id)?.to===other.id) state.invites.delete(player.id);
    if(state.invites.get(other.id)?.to===player.id) state.invites.delete(other.id);
    return;
  }
  if(blocked(state,player.id,other.id)) throw new Error("Недоступно");
  if(message.action==="request"){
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
  const invitation=state.invites.get(other.id);
  if(message.action==="decline"){
    if(invitation?.to===player.id) state.invites.delete(other.id);
    if(state.invites.get(player.id)?.to===other.id) state.invites.delete(player.id);
    return;
  }
  if(peer.hidden || self.hidden || !state.connected.has(otherToken) || state.matches.has(other.id)
    || state.waiting.has(token) || state.waiting.has(otherToken)) throw new Error("Игрок недоступен");
  if(message.action==="challenge" && (self.contacts.includes(other.id) || state.results.get(player.id)?.opponentId===other.id)){
    if((state.cooldown.get(player.id)??0)>now) throw new Error("Подождите");
    state.cooldown.set(player.id,now+15000);
    state.invites.set(player.id,{to:other.id,until:now+60000});
    return;
  }
  if(message.action==="accept" && invitation?.to===player.id && invitation.until>now) return otherToken;
  throw new Error("Приглашение недоступно");
}

export function socialView(state:LeagueState,user:Rank,byId:Map<string,Rank>,now:number):SocialView{
  const self=network(state,user.id);
  const lookup=(ids:string[])=>ids.flatMap(id=>byId.get(id)??[]);
  const incoming:string[]=[];
  let outgoing:Rank|undefined;
  for(const [sender,invite] of state.invites){
    if(invite.until<=now) continue;
    if(invite.to===user.id) incoming.push(sender);
    if(sender===user.id) outgoing=byId.get(invite.to);
  }
  const rival=state.results.get(user.id)?.opponentId;
  let rematchReady=false;
  const available=[...state.connected].flatMap(token=>{
    const id=state.users.get(token)?.id;
    if(!id || !byId.has(id) || state.network.get(id)?.hidden || state.matches.has(id) || state.waiting.has(token) || blocked(state,user.id,id)) return [];
    if(id===rival && !self.hidden && !outgoing && !incoming.length && (state.cooldown.get(user.id)??0)<=now) rematchReady=true;
    return self.contacts.includes(id)?[id]:[];
  });
  const sent=[...state.network].flatMap(([id,entry])=>entry.pending.includes(user.id)?[id]:[]);
  return {sent,rematchReady,contacts:lookup(self.contacts).sort((left,right)=>right.rating-left.rating),pending:lookup(self.pending),
    blocked:self.blocked.map(id=>({id,name:byId.get(id)?.name??"#"+id.slice(0,6)})),
    hidden:self.hidden,available,incoming:lookup(incoming),outgoing,
    recent:self.recent.flatMap(entry=>{
      const player=byId.get(entry.id);
      return player && !blocked(state,user.id,entry.id)?[{...player,meeting:entry}]:[];
    })};
}
