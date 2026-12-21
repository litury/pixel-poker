import {useContext,useState} from "react";
import {useShallow} from "zustand/react/shallow";
import {useGame} from "@/store/game";
import {useText} from "@/components/locale";
import {Crown,PlayingCard} from "@/components/cards";
import {Counter} from "@/components/arcade/Counter";
import {SeatAvatar} from "./SeatAvatar";
import {ChipStack} from "./ChipStack";
import {cashAt} from "./feedback";
import {describeMove,TableOptions,TurnMeter} from "./TableTools";
import {rivals} from "@/lib/game/crew";
import {payout} from "@/lib/game";

const verbs = {sb:"МБ",bb:"ББ",fold:"Сброс",raise:"Рейз",bet:"Ставка",check:"Чек",call:"Колл",allin:"Олл-ин"};

function FoldedPocket({cards,online,net}:{cards:number[];online:boolean;net:number}){
  const [hidden,setHidden]=useState(online);
  const action=hidden?"Показать сброшенные карты":"Скрыть сброшенные карты";
  return <button type="button" className="pocket" title={action} onClick={()=>setHidden(value=>!value)}>
    <span className="fold-action">{action}</span>
    {cards.map(card=><span key={card} className={"fold-card"+(hidden?" concealed":"")}>
      <span aria-hidden={hidden}><PlayingCard card={card}/></span>
      <span aria-hidden="true"><PlayingCard/></span>
    </span>)}
    <span className="pass-stamp">Пас{net<0?" −"+Math.abs(net):""}</span>
  </button>;
}
export const assistance={bot:"Компьютерный соперник",auto:"Автопилот принимает решения",coach:"Тренер подсказывает, игрок решает сам"};

export function Assistance({mode}:{mode:keyof typeof assistance}){
  return <svg className={"ai-mark ai-"+mode} role="img" aria-label={assistance[mode]} viewBox="0 0 16 16">
    <title>{assistance[mode]}</title>
    <path fill="#14132d" d="M5 0h6v4h4v3h1v6h-2v3H2v-3H0V7h1V4h4z"/>
    <path fill="currentColor" d="M7 1h2v4h5v8H2V5h5zM4 13h8v2H4z"/>
    <path fill="#14132d" d={mode==="auto"?"M6 6h2v1h2v1h2v2h-2v1H8v1H6z":mode==="bot"?"M4 7h3v3H4zm5 0h3v3H9z":"M4 7h8v2H9v2H7V9H4z"}/>
  </svg>;
}

type SeatProps={
  animate:boolean;
  highlighted:number[];
  net:number;
  inspect:(id:string)=>void;
  control:(id:string,human:boolean)=>keyof typeof assistance|null;
};

export function TableSeats({animate,highlighted,net,inspect,control}:SeatProps){
  const {t,en,playerName}=useText();
  const {timer,blinds}=useContext(TableOptions);
  const [manualPause,suspended,game,room,heroId,seats]=useGame(useShallow(state=>[
    state.manualPause,state.suspended,state.game,state.room,state.heroId,state.seats
  ] as const));
  const hand=game?.handNumber;
  const stage=game?.street;
  const over=game?.handOver;
  const results=game?.results??[];
  const split=results[0]?.winners.length>1;
  const event=game?.history.at(-1);
  const actionKey=hand+":"+game?.history.length;
  const actorId=event?.playerId;
  const action=event?.type;
  const rotated = Math.max(0,room?.seats.findIndex(seat=>seat?.seatId===heroId)??0);
  return Array.from({length:6},(_,place)=>{
    const slot = (place+rotated)%6;
    const seat = room?.seats[slot];
    const index = room ? game?.players.findIndex(player=>player.id===seat?.seatId)??-1 : slot;
    const player = game?.players[index];
    const personality=room?seat?.personality:seats[index]?.personality;
    const portrait=personality?rivals[personality].portrait:seat?.profile?.avatar??slot;
    const mine = room ? !!seat && seat.seatId===room.mySeatId : player?.id===heroId;
    const face=<SeatAvatar key={seat?.seatId??slot} mine={mine} slot={portrait} crew={!!personality} profile={seat?.profile}/>;
    const mode=player && control(player.id,player.isHuman);
    const active = player && !over && game?.toAct===index;
    const visible = mine || (stage==="showdown" && !player?.folded);
    const paid = player && results.reduce((sum,result)=>sum+payout(result,player.id),0);
    const winner=!!paid;
    const previous=game?.history.findLast(move=>move.playerId===player?.id);
    const expired=previous?.timedOut && !active && !winner && (player?.folded || previous===event);
    const last = player && game?.history.filter(event=>event.playerId===player.id && event.street===stage).at(-1);
    const label = player?.folded?"Сброс":player?.allIn?"Олл-ин":last ? verbs[last.type] : "";
    return <div key={place} className={["seat","seat"+place,active?"turn":"",mine?"mine":"",winner?"winner":"",player?.folded?"folded":"",player?.allIn && !over?"committed-all":""].join(" ")}>
      {player && game ? <>
        {mine && player.folded ? <FoldedPocket key={"fold-"+hand} cards={player.hole} online={!!room} net={net}/> :
        <div key={"pocket-"+hand} className="pocket">{player.hole.map((card,order)=>
          <PlayingCard key={hand+"-"+order+"-"+visible} card={visible?card:undefined} delay={!mine && visible && over?place*40+order*35:0} highlight={visible && highlighted.includes(card)}/>)}
        </div>}
        {animate && player.id===actorId && action==="check" && !over && <i key={actionKey} className="knock" aria-hidden/>}
        <button className="seat-tag" data-player={player.id} data-paid={paid} data-net={(paid??0)-player.totalCommitted} onClick={()=>inspect(player.id)}>
          {animate && player.id===actorId && action==="allin" && <i key={actionKey} className="pixel-fx fx-sparks" aria-hidden/>}
          {over && room?.reactions?.[player.id]!==undefined ?
            <span className="table-emote" key={"reaction"+hand} data-face={room.reactions[player.id]}>{["Класс!","Ого!","GG"][room.reactions[player.id]]}</span>:
            animate && over && winner && <i key={"smile"+hand} className="pixel-fx fx-reaction" aria-hidden/>}
          {face}
          <span className="identity"><span className="player-name">{mine?t("Вы"):playerName(player,room)}</span>
          <span className="stack" aria-label={"Фишки: "+player.stack}><span className="chip"/>{blinds?(player.stack/game.bb).toLocaleString("ru-RU",{maximumFractionDigits:1})+" ББ":<Counter key={hand+":"+paid+":"+animate} amount={player.stack} paid={animate?paid??0:0} delay={cashAt}/>}</span></span>
          {game.button===index && <small className="dealer" title="Дилер" aria-label="Дилер"/>}
          {mode && !seat?.away && seat?.connected!==false && <Assistance mode={mode}/>}
          <span className="role">{seat?.away?"ПАУЗА":seat && !seat.connected && !seat.isBot?"ОФЛАЙН":""}</span>
        </button>
        {expired?<span key={"expired-"+hand} className="move expired-move" role="status">
          <span aria-hidden>{en?"Time up":"Время вышло"}</span><b>{describeMove(previous,en)}</b>
        </span>:<span key={"move-"+label+":"+player.committed} className="move">
          {winner?<><Crown/> {split?t("Доля"):t("Банк")} {paid}</>:over?null:active?mine?t("Ваш ход"):t("Ход"):player.folded?null:last?.type==="sb" || last?.type==="bb"?<span className="blind" title={last.type==="sb"?"Малый блайнд":"Большой блайнд"}>{t(label)}</span>:t(label)}
          {!over && !player.folded && player.committed>0 && <span className="stake" aria-label={"На столе "+player.committed}><ChipStack amount={player.committed}/>{player.committed}</span>}
          {active && (room?.turnDeadline || (!room && timer && mine)) && <TurnMeter key={actionKey} hand={game.handNumber} step={game.history.length} mine={mine} deadline={room?.turnDeadline} paused={!room && (manualPause || suspended)}/>}
        </span>}
      </> : seat ? <div className="seat-tag">{face}<span className="identity"><span className="player-name">{seat.profile?.displayName??playerName({name:seat.name,isHuman:!seat.isBot})}</span><small>{seat.isBot?(en?"Bot":"Бот"):seat.away?t("Пауза"):(en?"Seated":"За столом")}</small></span></div>
      : room && !game && !room.mySeatId && <span className="seat-number">№ {slot+1}</span>}
    </div>;
  });
}
