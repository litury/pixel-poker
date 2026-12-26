import { applyAction, applyTimeout, newHand, type GameState, type PlayerAction } from "../game";
import {publicReview,type Review} from "./review";
import {rankedTable} from "./progress";
import {blocked,clearChallenges,recordMeeting,socialAction,socialView,type Network,type SocialMessage,type SocialView} from "./social";
import { DUEL_SECONDS, MAX_SEATS, NEXT_HAND_MS, react, redactGame, START_STACK, type RoomView } from "./protocol";

export const LEAGUE = "ranked-v1";
export const ROUNDS = 6;
export const levels=[1030,1120,1250,1400] as const;
const divisions=["Бронза","Серебро","Золото","Алмаз","Легенда"] as const;
export function rankProgress(_rating:number){
  const next=levels.find(level=>level>_rating);
  const floor=next?levels[levels.indexOf(next)-1]??1000:levels[levels.length-1];
  return {next,floor};
}
export function division(_rating:number){
  const index=levels.findIndex(level=>_rating<level);
  return divisions[index<0?levels.length:index];
}
const turnMs = DUEL_SECONDS * 1000;
const graceMs = 45000;

export interface Rank {
  profile?:import("./protocol").TableProfile;
  balance?:number;
  profit?:number;
  guest?:boolean;
  avatar?:number;
  form?:number[];
  id: string;
  name: string;
  rating: number;
  games: number;
  wins: number;
  place?: number;
  month?: string;
  points?: number;
}

export interface Outcome {
  opponentId:string|null;
  friendly:boolean;
  review?:Review;
  stacks?: number[];
  delta: number;
  opponent: string;
  score: number;
  chipDelta?:number;
  reason: "chips" | "timeout" | "quit" | "void";
}

export interface Duel {
  buyIn?:number;
  missed?:Record<string,boolean>;
  id:string;
  usedAuto?:string[];
  auto?:Record<string,boolean>;
  coaching?: Record<string,boolean>;
  reactions?:Record<string,number>;
  readyIds?:string[];
  friendly?:boolean;
  ids: string[];
  game: GameState;
  deadline: number;
  reconnectUntil?:number;
  offline: Record<string, number>;
}

export interface LeagueState {
  onDuelChange?: (_duel: Duel) => void;
  onHand?:(duel:Duel)=>void;
  onFinish?:(duel:Duel,results:Outcome[])=>void;
  onChange?:(token:string)=>void;
  network:Map<string,Network>;
  connected:Set<string>;
  invites:Map<string,{to:string;until:number}>;
  cooldown:Map<string,number>;
  onEvent?:(event:"match_start"|"match_end"|"match_timeout"|"league_hand")=>void;
  revision?:number;
  follows?:Map<string,string[]>;
  users: Map<string, Rank>;
  waiting: Map<string,"ranked">;
  matches: Map<string, Duel>;
  results: Map<string, Outcome>;
}

export function newLeague(): LeagueState {
  return { users: new Map(), waiting:new Map(), matches: new Map(), results: new Map(),network:new Map(),connected:new Set(),invites:new Map(),cooldown:new Map() };
}

export interface LeagueView {
  profiles?:Record<string,import("./protocol").TableProfile>;
  visibilityRevision?:number;
  testLeague?:boolean;
  finalHand?:GameState;
  social?:SocialView;
  friendly?:boolean;
  season?: Rank[];
  friends?: Rank[];
  month?: string;
  type: "league";
  top: Rank[];
  me?: Rank;
  waiting: boolean;
  online: number;
  result?: Outcome;
  rivalPortrait?:import("./protocol").TableProfile;
  table?: RoomView;
}

export type LeagueMessage =
  | {type:"coach";on:boolean}
  | {type:"auto";on:boolean}
  | {type:"react";hand:number;face:number}
  | {type:"deal";hand:number}
  | SocialMessage
  | {type:"follow";id:string;enabled:boolean}
  | {type:"queue"; name:string;practice?:boolean}
  | {type:"cancelQueue"}
  | {type:"leave"}
  | {type:"act"; action:PlayerAction; hand:number; step:number;automatic?:boolean};

export function findDuel(_state:LeagueState, _token:string) {
  const id = _state.users.get(_token)?.id;
  return id ? _state.matches.get(id) : undefined;
}

function finish(_state:LeagueState, _duel:Duel, _score:number, _reason:Outcome["reason"],_now:number) {
  _state.onEvent?.("match_end");
  if(_reason==="timeout") _state.onEvent?.("match_timeout");
  _state.revision=(_state.revision??0)+1;
  const month=new Date(_now).toISOString().slice(0,7);
  const [first,second] = _duel.ids.map(token=>_state.users.get(token)!);
  const expected = 1 / (1 + 10 ** ((second.rating-first.rating)/400));
  const cancelled=_reason==="void";
  const delta = _duel.friendly || cancelled?0:Math.round(32 * (_score-expected));
  const final=_duel.game.players.map(player=>player.stack);
  if(!_duel.game.handOver && !cancelled) final[_score===1?0:1]+=_duel.game.players.reduce((sum,player)=>sum+player.totalCommitted,0);
  const outcomes:Outcome[]=[];
  for (const [index,player] of [first,second].entries()) {
    const points = index && delta ? -delta : delta;
    const value = index ? 1-_score : _score;
    const rival=index?first:second;
    if(!cancelled) recordMeeting(_state,player.id,rival.id,value);
    if(!_duel.friendly && !cancelled){
      player.points=(player.month===month?player.points??0:0)+(value===1?3:value===0?0:1);
      player.month=month;
      player.rating += points;
      player.games++;
      if(value===1) player.wins++;
    }
    const stacks=cancelled?undefined:[final[index],final[1-index]];
    const chipDelta=_duel.buyIn && !cancelled ? final[index]-_duel.buyIn : undefined;
    const review=publicReview(_duel.game);
    const outcome={score:value,delta:points,chipDelta,opponent:rival.name,opponentId:rival.id,friendly:!!_duel.friendly,reason: _reason,stacks,review};
    outcomes.push(outcome);
    _state.results.set(player.id,outcome);
    _state.matches.delete(player.id);
  }
  _state.onFinish?.(_duel,outcomes);
}

function settle(_state:LeagueState, _duel:Duel, _now:number) {
  _state.onDuelChange?.(_duel);
  const {game} = _duel;
  if(game.handOver){
    _state.onEvent?.("league_hand");
    _state.onHand?.(_duel);
  }
  delete _duel.reconnectUntil;
  _duel.deadline = _now + (game.handOver ? NEXT_HAND_MS : turnMs);
  if (!game.handOver || (game.handNumber<ROUNDS && game.players.every(player=>player.stack>0))) return;
  const [first,second] = game.players;
  finish(_state,_duel,first.stack===second.stack ? 0.5 : Number(first.stack>second.stack),"chips",_now);
}

function startMatch(_state:LeagueState,_ids:string[],_now:number,_friendly:boolean){
  const seats=_ids.map(entry=>{
    const {id,name}=_state.users.get(entry)!;
    clearChallenges(_state,id);
    _state.results.delete(id);
    return {id,name,stack:_friendly?START_STACK:rankedTable.stack,isHuman:true};
  });
  const game=newHand(seats,crypto.getRandomValues(new Uint8Array(1))[0]%2,{handNumber:1,...(!_friendly && rankedTable)});
  const match={id:crypto.randomUUID(),ids: _ids,game,offline:{},deadline:_now+turnMs,friendly: _friendly,buyIn:_friendly?undefined:rankedTable.stack};
  _state.onEvent?.("match_start");
  for(const seat of seats) _state.matches.set(seat.id,match);
  _state.onDuelChange?.(match);
}

export function leagueMessage(_state:LeagueState,_token:string,_message:LeagueMessage,_now:number,_pixelId?:string) {
  const duel = findDuel(_state,_token);
  if(_message.type==="deal"){
    if(!duel?.game.handOver || duel.game.handNumber!==_message.hand) return;
    const id=_state.users.get(_token)!.id;
    if(duel.offline[id]) return;
    const ready=duel.readyIds??=[];
    if(ready.includes(id)) return;
    ready.push(id);
    if(duel.game.players.every(player=>ready.includes(player.id))) duel.deadline=_now;
    _state.onDuelChange?.(duel);
    return;
  }
  if(_message.type==="auto" && duel && typeof _message.on==="boolean"){
    const id=_state.users.get(_token)!.id;
    if(_message.on && duel.coaching?.[id]===false) throw new Error("Включите тренера");
    (duel.auto??={})[id]=_message.on;
    _state.onDuelChange?.(duel);
    return;
  }
  if(_message.type==="coach" && duel && typeof _message.on==="boolean"){
    const coaching=duel.coaching??={};
    coaching[_state.users.get(_token)!.id]=_message.on;
    if(!_message.on && duel.auto) delete duel.auto[_state.users.get(_token)!.id];
    _state.onDuelChange?.(duel);
    return;
  }
  if(_message.type==="react" && duel){
    react(duel.game,_state.users.get(_token)!.id,duel.reactions??={},_message.hand,_message.face);
    _state.onDuelChange?.(duel);
    return;
  }
  if(_message.type==="social" && !duel){
    const rival=socialAction(_state,_token,_message,_now);
    _state.onChange?.(_token);
    for(const [other,player] of _state.users) if(player.id===_message.id) _state.onChange?.(other);
    if(rival) startMatch(_state,[rival,_token],_now,true);
    return;
  }
  if(_message.type==="follow"){
    if (duel && !duel.game.players.some(player => player.id === _message.id)) throw new Error("Нет игрока");
    const user=_state.users.get(_token);
    if(!user || user.id===_message.id || blocked(_state,user.id,_message.id) || typeof _message.enabled!=="boolean" ||
      ![..._state.users.values()].some(entry=>entry.id===_message.id && entry.games)) throw new Error("Нет игрока");
    _state.follows??=new Map();
    const ids=new Set(_state.follows.get(user.id));
    if(_message.enabled) ids.add(_message.id);
    else ids.delete(_message.id);
    if(ids.size>50) throw new Error("Лимит друзей");
    _state.follows.set(user.id,[...ids]);
    _state.onChange?.(_token);
    return;
  }
  if(_message.type==="cancelQueue" || _message.type==="leave") {
    _state.waiting.delete(_token);
    if(duel && _message.type==="leave") finish(_state,duel,Number(duel.ids[1]===_token),"quit",_now);
    return;
  }
  if(_message.type==="queue" && !duel && !_state.waiting.has(_token)) {
    if(_message.practice) throw new Error("Обновите игру для поиска соперника");
    const name=_message.name.trim().slice(0,16);
    if(!name) throw new Error("Укажите имя");
    const player=_state.users.get(_token) ?? {id:_pixelId??crypto.randomUUID(),rating:1000,games:0,wins:0,name};
    if(!_state.users.has(_token) || player.name!==name) _state.revision=(_state.revision??0)+1;
    player.name=name;
    _state.users.set(_token,player);
    _state.onChange?.(_token);
    _state.results.delete(player.id);
    clearChallenges(_state,player.id);
    for(const rival of _state.waiting.keys()){
      if(blocked(_state,player.id,_state.users.get(rival)!.id)) continue;
      _state.waiting.delete(rival);
      startMatch(_state,[rival,_token],_now,false);
      return;
    }
    _state.waiting.set(_token,"ranked");
    return;
  }
  if(!duel || _message.type!=="act") throw new Error("Действие недоступно в лиге");
  if(_message.automatic && !duel.auto?.[_state.users.get(_token)!.id]) throw new Error("Автоход недоступен");
  const {game}=duel;
  const {action}=_message;
  if(game.handOver || _now>=duel.deadline || game.players[game.toAct]?.id!==_state.users.get(_token)?.id ||
      _message.hand!==game.handNumber || _message.step!==game.history.length ||
      !["fold","check","call","allin","raise","bet"].includes(action.type) ||
      (["raise","bet"].includes(action.type) && !Number.isSafeInteger(action.amount))) {
    throw new Error("Ход недоступен");
  }
  duel.game=applyAction(game,action);
  if(duel.missed) delete duel.missed[game.players[game.toAct].id];
  if(_message.automatic && !duel.usedAuto?.includes(_token)) (duel.usedAuto??=[]).push(_token);
  settle(_state,duel,_now);
  if(duel.game.handOver && !findDuel(_state,_token)) return duel.game;
}

export function presence(_state:LeagueState,_token:string,_connected:boolean,_now:number) {
  if(_connected) _state.connected.add(_token);
  else _state.connected.delete(_token);
  if(!_connected){
    _state.waiting.delete(_token);
  }
  const duel=findDuel(_state,_token);
  const player=_state.users.get(_token);
  if(!_connected && player) clearChallenges(_state,player.id);
  if(!duel || !player) return;
  _state.onDuelChange?.(duel);
  if(!_connected && duel.auto) delete duel.auto[player.id];
  if(!_connected) duel.readyIds=duel.readyIds?.filter(id=>id!==player.id);
  if(_connected){
    if(duel.offline[player.id] && !duel.game.handOver && duel.game.players[duel.game.toAct]?.id===player.id){
      duel.deadline=Math.min(duel.deadline,_now+turnMs);
    }
    delete duel.offline[player.id];
  }
  else if(!duel.offline[player.id]) {
    duel.offline[player.id]=_now+graceMs;
    if(!duel.game.handOver && duel.game.players[duel.game.toAct]?.id===player.id){
      duel.reconnectUntil??=Math.min(duel.deadline,_now)+graceMs;
      duel.deadline=duel.offline[player.id]=duel.reconnectUntil;
    }
  }
}

export function advanceLeague(_state:LeagueState,_now:number) {
  let next=Infinity;
  for(const [id,invite] of _state.invites){
    if(invite.until<=_now) _state.invites.delete(id);
    else next=Math.min(next,invite.until);
  }
  for(const [id,until] of _state.cooldown) {
    if(until<=_now) _state.cooldown.delete(id);
    else next=Math.min(next,until);
  }
  for(const duel of new Set(_state.matches.values())) {
    const {game}=duel;
    const [first,second]=game.players.map(player=>duel.offline[player.id]??Infinity);
    if(Math.min(first,second)<=_now) {
      if(first===second) finish(_state,duel,.5,"void",_now);
      else finish(_state,duel,Number(second<first),"timeout",_now);
      continue;
    }
    if(!game.handOver && _now>=duel.deadline){
      const actor=game.players[game.toAct];
      if(duel.missed?.[actor.id]){
        finish(_state,duel,Number(game.toAct===1),"timeout",_now);
        continue;
      }
      (duel.missed??={})[actor.id]=true;
      const token=duel.ids[game.toAct];
      if(!duel.usedAuto?.includes(token)) (duel.usedAuto??=[]).push(token);
      duel.game=applyTimeout(game);
      settle(_state,duel,_now);
      if(!_state.matches.has(actor.id)) continue;
    }else if(game.handOver && _now>=duel.deadline) {
      duel.reactions={};
      duel.readyIds=[];
      duel.usedAuto=[];
      duel.game=newHand(game.players,1-game.button,{handNumber:game.handNumber+1,sb:game.sb,bb:game.bb});
      settle(_state,duel,_now);
    }
    const actor=duel.game.players[duel.game.toAct];
    if(!duel.game.handOver && actor && duel.offline[actor.id]){
      if (!duel.reconnectUntil || duel.deadline !== duel.offline[actor.id]) _state.onDuelChange?.(duel);
      duel.reconnectUntil??=duel.offline[actor.id];
      duel.deadline=duel.offline[actor.id]=duel.reconnectUntil;
    }
    next=Math.min(next,duel.deadline,...Object.values(duel.offline));
  }
  return next;
}

export function standings(_state:LeagueState,_hidden?:ReadonlySet<string>) {
  return [..._state.users.values()].filter(player=>player.games>0 && !_hidden?.has(player.id))
    .sort((left,right)=>right.rating-left.rating || right.wins-left.wins || left.id.localeCompare(right.id))
    .map((player,index)=>({...player,place:index+1,form:_state.network.get(player.id)?.form}));
}

export function boards(_state:LeagueState,_month=new Date().toISOString().slice(0,7),_privateProfiles:ReadonlySet<string>=new Set()){
  const hidden=new Set<string>();
  for(const token of _privateProfiles){
    const user=_state.users.get(token);
    if(user) hidden.add(user.id);
  }
  const ranking=standings(_state,hidden);
  const season=ranking.filter(entry=>entry.month===_month)
    .sort((left,right)=>(right.points??0)-(left.points??0)).slice(0,50)
    .map((entry,index)=>({...entry,place:index+1}));
  const byId=new Map<string,Rank>(ranking.map(entry=>[entry.id,entry]));
  for(const player of _state.users.values()) if(!player.games && !hidden.has(player.id)) byId.set(player.id,player);
  return {month: _month,revision:_state.revision,season,top:ranking.slice(0,50),byId};
}

export function leagueView(_state:LeagueState,_token:string,_online:number,_ranking=boards(_state),_finalHand?:GameState):LeagueView {
  const user=_state.users.get(_token);
  const duel=findDuel(_state,_token);
  const view:LeagueView={type:"league",online: _online,waiting:_state.waiting.has(_token),friendly:false,
    me:user && (_ranking.byId.get(user.id)??user),top:duel?[]:_ranking.top,result:user&&_state.results.get(user.id)};
  if(!duel){
    if(user && _finalHand?.handOver && _finalHand.players.some(player=>player.id===user.id)){
      view.finalHand=redactGame(_finalHand,user.id);
    }
    if(user) view.social=socialView(_state,user,_ranking.byId,Date.now());
    view.month=_ranking.month;
    view.season=_ranking.season;
    view.friends=(user && _state.follows?.get(user.id) || []).flatMap(id=>_ranking.byId.get(id)??[])
      .sort((left,right)=>right.rating-left.rating);
  }
  if(duel && user) {
    view.friendly=duel.friendly;
    const game=duel.game;
    const seats:RoomView["seats"]=Array(MAX_SEATS).fill(null);
    game.players.forEach((player,index)=>{
      const coached=duel.coaching?.[player.id]??true;
      seats[index*3]={name:player.name,seatId:player.id,isBot:false,connected:!duel.offline[player.id],reconnectUntil:duel.offline[player.id],away:false,leaving:false,coached,auto:coached && !!duel.auto?.[player.id]};
      const ranked = _ranking.byId.get(player.id);
      if (ranked?.games && player.id !== user.id && !blocked(_state, user.id, player.id)) {
        const {rating, games, wins} = ranked;
        seats[index*3]!.leagueStats = {rating, games, wins, saved: !!_state.follows?.get(user.id)?.includes(player.id)};
      }
    });
    view.table={reactions:duel.reactions,code:"Лига",seats,mySeatId:user.id,hostSeatId:null,started:true,game:redactGame(game,user.id),
      canDeal:game.handOver && !duel.offline[user.id],readyIds:duel.readyIds,
      turnSeconds:duel.offline[game.players[game.toAct]?.id]?graceMs/1000:DUEL_SECONDS,missedTurn:!!duel.missed?.[user.id],
      turnDeadline:game.handOver?null:duel.deadline,nextHandAt:game.handOver?duel.deadline:null,serverNow:Date.now()};
  }
  return view;
}
