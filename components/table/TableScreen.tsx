"use client";
import {useShallow} from "zustand/react/shallow";
import {useState,useEffect,type ReactNode} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {useRouter} from "next/navigation";
import { useGame } from "@/store/game";
import { ActionBar,Countdown } from "./parts/ActionBar";
import { PokerTable } from "./parts/PokerTable";
import { Controls,Popup,Icon,LivePanel } from "@/components/arcade";
import {ConnectionIssue} from "@/components/roomSocket";
import { SERIES_LENGTH } from "@/lib/training";
import {TableOptions,TableSettings,useTableOptions} from "./parts/TableTools";
import {MoveFeed,MoveLog,type FeedPanel} from "./parts/MoveFeed";
import {Coach} from "./parts/Coach";
import {useAutoPlay} from "./useAutoPlay";
import {useText} from "@/components/locale";
import {chips,signed} from "@/lib/room/progress";

const Analysis = dynamic(()=>import("./parts/Analysis"));

export function TableScreen({management,connected=true,league,leave}:{management?:ReactNode;connected?:boolean;leave?:(_afterHand:boolean)=>void;league?:{exit:()=>void;rating:number;rounds:number;friendly?:boolean}}) {
  const router=useRouter();
  const [feed,setFeed]=useState<FeedPanel>(null);
  const [exit,setExit]=useState<"now"|"later"|null>(null);
  const {settings,toggle}=useTableOptions();
  const {t,en}=useText();
  const [game,room,heroId,kind,newSession,practice,reward]=useGame(useShallow(state=>[
    state.game,state.room,state.heroId,state.kind,state.newSession,
    state.practice,state.reward,
  ] as const));
  const done=practice.hands===SERIES_LENGTH;
  const fresh=done && !game?.handOver;
  const progress=fresh?0:practice.hands;
  const profit=fresh?0:practice.net;
  const [panel,show]=useState<"history"|"room"|"new"|"quit"|null>(null);
  const people=room?.quick?room.seats.filter(seat=>seat && !seat.isBot).length:0;
  const bots=room?.quick?room.seats.filter(seat=>seat?.isBot).length:0;
  const session=room?.session;
  const {enabled,setAuto}=useAutoPlay(connected,!!panel);
  useEffect(()=>{
    if(kind!=="solo" || panel!=="history") return;
    const state=useGame.getState();
    if(state.manualPause) return;
    state.togglePause();
    return ()=>{
      const current=useGame.getState();
      if(current.kind==="solo" && current.manualPause) current.togglePause();
    };
  },[kind,panel]);
  const active=kind==="solo" || (room?.started && game);
  const hero=game?.players.find(player=>player.id===heroId);
  const seat=room?.seats.find(entry=>entry?.seatId===room.mySeatId);
  const playing=room?.quick && hero && !game?.handOver && !seat?.leaving;
  useEffect(()=>{
    const sync=()=>window.dispatchEvent(new Event("pixel-navigation"));
    sync();
    return ()=>{queueMicrotask(sync);};
  },[]);
  useEffect(()=>{
    if(exit && room && connected && (!room.mySeatId || (exit==="now" && seat?.leaving))) router.replace("/");
  },[exit,room,seat,connected,router]);
  function depart(when:"now"|"later"){
    if(!connected || !leave) return;
    setExit(when);
    show(null);
    leave(when==="later");
  }
  const controls=active && (kind==="solo" || !!room?.mySeatId);
  const turn=game && !game.handOver && game.players[game.toAct]?.id===heroId;
  const deadline=room?.turnDeadline??room?.nextHandAt;
  const clock=active && room && controls ? <span className="panel-clock">{t(turn?"Ваш ход":game?.handOver?"Далее":"Соперник")} {deadline && <Countdown deadline={deadline}/>}</span>:null;
  let title:ReactNode="PIXEL POKER";
  if(room?.wallet){
    title=<span className="session-net" aria-label={en?"Balance":"Баланс"}><span className="chip"/> {chips(room.wallet.balance)}</span>;
  }else if(session){
    const label=session.lastAuto?t("Авто"):en?"Session":"Сессия";
    title=<span className="session-net" key={session.hands}>{label} {signed(session.lastAuto?session.auto:session.manual)}</span>;
  }
  let subtitle=(room?.code??"…")+(game?" · №"+game.handNumber:"");
  if(league){
    const label=league.friendly?t("Без Elo"):t("Лига")+" · "+league.rating+" Elo";
    subtitle=label+" · "+game?.handNumber+"/"+league.rounds;
  }else if(kind==="solo"){
    subtitle=enabled?(en?"Auto · no XP":"Авто · без XP"):t("Серия")+" "+progress+"/"+SERIES_LENGTH+" · "+signed(profit);
  }else if(room?.quick){
    subtitle=room.wallet?.bonus?(en?"Bonus +":"Начислено +")+room.wallet.bonus:
      game?.bb===5?(en?"Table 2/5":"Стол 2/5"):
      (en?"Players ":"Люди ")+people+(en?" · Bots ":" · Боты ")+bots;
  }
  const navigation=league || (leave && room?.mySeatId)
    ?<button className="square table-back" aria-label={league?t("Сдаться"):en?"Leave table":"Выйти из-за стола"} onClick={()=>show("quit")}><Icon name="exit"/></button>
    :<Link href="/" replace className="square table-back" aria-label={t("В лобби")}><Icon name="exit"/></Link>;
  return <TableOptions.Provider value={settings}><LivePanel.Provider value={clock}><main className="game-shell">
    <div className="lake-life" aria-hidden>
      <div className="lake-scene"><i className="dusk-cloud"/><i className="moon-path"/><i className="cabin"/></div>
      <i className="night-stars"/><i className="meteor"/><i className="firefly"/><i className="firefly"/>
    </div>
    <header className="toolbar">
      {!game && navigation}
      <div className="table-title">{title}<small className={room?.quick?"quick-count":undefined}>{subtitle}</small>
        {kind==="solo" && <span className="series-track"><span style={{width:progress*100/SERIES_LENGTH+"%"}}/></span>}
      </div>
      {management && active && <button className="square" onClick={()=>show("room")}>{t("Стол")}</button>}
      {kind==="solo" && <button className="square restart" aria-label={t("Новый стол")} onClick={()=>show("new")}>↻</button>}
      <button className="square" aria-label={t("История")} onClick={()=>show("history")}><Icon name="history"/></button>
      <Controls><TableSettings toggle={toggle}/></Controls>
    </header>
    {!connected && <ConnectionIssue playing={!!active}/>}
    <PokerTable automatic={enabled}/>
    {game && <MoveFeed key={game.handNumber} navigation={navigation} panel={feed} select={setFeed} leaving={!!seat?.leaving}/>}
    <div className={"console"+(active && controls && hero?" coached":"")}>
      {game && feed==="log" && <MoveLog key={"log-"+game.handNumber} close={()=>setFeed(null)}/>}
      {room?.seats.some(seat=>seat?.seatId===heroId && seat.away) && active ? <button className="key mint" onClick={()=>show("room")}>Вернуться к игре</button> :
        !enabled && kind==="solo" && done && game?.handOver ? <button className="series-end finish-series" onClick={()=>show("history")}>
          <strong>Итог {profit>0?"+":""}{profit} · +{practice.xp} XP</strong>
          {!!practice.decisions && <span>Хороших ходов: {practice.accurate}/{practice.decisions}</span>}
          <small>Рекорд {practice.best} · Разбор ›</small>
        </button> :
        !enabled && kind==="solo" && game?.handOver && reward ? <Link className="series-end" href="/profile">★ {reward} ›</Link> :
        controls && hero && <Coach key={game?.handNumber} auto={enabled} setAuto={setAuto}/>}
      {active && connected && !room?.waitingForSeat && <ActionBar auto={enabled} takeOver={()=>setAuto(false)}/>}
      {!active && management}
      {active && !room?.mySeatId && management && (room?.quick?
        <div className="quick-wait" role="status">{room.waitingForSeat?(en?"You join next hand":"Сыграете со следующей раздачи"):(en?"Watching":"Наблюдение")}<Link href="/">{en?"Lobby":"В лобби"}</Link></div>:
        <button className="key mint" onClick={()=>show("room")}>Занять место</button>)}
    </div>
    {panel==="quit" && !connected ? <Popup title={en?"Connection lost":"Нет связи"} close={()=>show(null)}>
      <div className="exit-sheet">
        <p>{en?"The server cannot confirm your exit. Play continues without you.":"Сервер не может подтвердить выход. Игра продолжится без вас."}</p>
        <div className="paired-actions">
          <button className="key" onClick={()=>show(null)}>{en?"Wait":"Подождать"}</button>
          <Link className="key red" href="/" replace>{t("В лобби")}</Link>
        </div>
      </div>
    </Popup> : panel==="quit" && !league ? <Popup title={en?"Leave table?":"Выйти из-за стола?"} close={()=>show(null)}>
      <div className="exit-sheet">
        <p>{hero && !game?.handOver
          ?en?"If you leave now, the table will check when possible or fold. Chips already in the pot stay in play.":"При выходе стол сыграет чек или сбросит карты, если нужен колл. Ставки останутся в банке."
          :en?"Your seat will be released.":"Ваше место освободится."}</p>
        {playing && <button className="key gold" disabled={!connected} onClick={()=>depart("later")}>{en?"Leave after hand":"Выйти после раздачи"}</button>}
        <div className="paired-actions">
          <button className="key" onClick={()=>show(null)}>{t("Продолжить")}</button>
          <button className="key red" disabled={!connected} onClick={()=>depart("now")}>{en?"Leave now":"Выйти сейчас"}</button>
        </div>
      </div>
    </Popup> : panel==="quit" && league ? <Popup title={t("Сдаться?")} close={()=>show(null)}>
      <p>{en?<>Your opponent wins. {league.friendly?"Your rating stays the same.":"Your rating will drop."}</>:<>Сопернику засчитается победа. {league.friendly?"Рейтинг не изменится.":"Ваш рейтинг снизится."}</>}</p>
      <div className="paired-actions exit-duel">
        <button className="key" onClick={()=>show(null)}>{t("Продолжить")}</button>
        <button className="key red" disabled={!connected} onClick={()=>{show(null);league.exit()}}>{t("Сдаться")}</button>
      </div>
    </Popup> : panel==="history"?<Analysis close={()=>show(null)}/> : panel && <Popup menu title={t(panel==="room"?"Стол":"Начать заново?")} close={()=>show(null)}>
      {panel==="room"? management : <>
        <p>{en?"Everyone starts with 200 chips. Past hands are available in History in the lobby.":"Все начнут с 200 фишек. Прошлые раздачи можно открыть в истории из лобби."}</p>
        <button className="key gold" onClick={()=>{newSession();show(null)}}>{t("Новый стол")}</button>
      </>}
    </Popup>}
  </main></LivePanel.Provider></TableOptions.Provider>;
}
