import {useState} from "react";
import {Icon,Segments} from "@/components/arcade";
import {useText} from "@/components/locale";
import {useProgress} from "@/components/useProgress";
import {MyAvatar} from "@/components/platform/MyAvatar";
import {Avatar} from "@/components/cards";
import type {LeagueMessage,LeagueView,Rank} from "@/lib/room/league";
import {chips,signed,type ChipBoard} from "@/lib/room/progress";

type Props={view:LeagueView;send:(message:LeagueMessage)=>void;select:(player:Rank)=>void};
const tabs=["top","chips","season"] as const;
type Tab=typeof tabs[number] | "friends";

function score(entry:Rank,tab:Tab){
  if(tab==="season") return entry.points;
  if(tab==="chips") return signed(entry.profit??0);
  return entry.rating;
}

function RankFilters({tab,change}:{tab:Tab;change:(tab:Tab)=>void}){
  const {en,t}=useText();
  return <div className="rank-filters">
    <Segments labels={[t("Лига"),en?"Chips":"Фишки",t("Сезон")]} label={t("Рейтинг")}
      index={tabs.findIndex(item=>item===tab)} select={index=>change(tabs[index])}/>
    <button className="follow" aria-label={t("Избранное")} aria-pressed={tab==="friends"}
      onClick={()=>change(tab==="friends"?"top":"friends")}><Icon name="star"/></button>
  </div>;
}

export function Leaderboard({view,send,select}:Props){
  const {en,t}=useText();
  const [tab,show]=useState<Tab>("top");
  const favorites=tab==="friends";
  const [period,choose]=useState(0);
  const ids=[...new Set([...view.top,...view.season??[],...view.friends??[]].map(row=>row.id))].sort();
  const data=useProgress<ChipBoard|{disabled:true}>({chipBoard:ids,weekly:tab==="chips" && period===1},tab==="chips",view.visibilityRevision);
  const disabled=data && "disabled" in data;
  const board=data && "disabled" in data?undefined:data;
  const rows:Rank[]=tab==="chips"?board?.rows??[]:view[tab]??[];
  const heading=tab==="chips"?(en?"Profit":"Прибыль"):tab==="season"?(en?"Points":"Очки"):"Elo";
  return <>
    <RankFilters tab={tab} change={show}/>
    <div key={tab} className="rank-rows menu-enter">
      {favorites && <strong>{t("Избранное")} · Elo</strong>}
      {disabled && tab==="chips" && <small>{en?"Chip tracking is off":"Учёт фишек выключен"}</small>}
      {!disabled && tab==="chips" && <>
        <Segments label={en?"Period":"Период"} labels={en?["All time","This week"]:["За всё время","Эта неделя"]} index={period} select={choose}/>
        <small>{en?"Quick table profit · No bonuses or autoplay":"Прибыль за быстрым столом · Без бонусов и автохода"}</small>
        {!!period && <small>{en?"Resets Monday at 00:00 UTC":"Новый зачёт: пн, 00:00 UTC"}</small>}
      </>}
      {tab==="season" && <small>{view.month} · {en?"Win +3 · Draw +1":"Победа +3 · Ничья +1"}</small>}
      {board===null && <small role="status">{en?"Balances unavailable":"Балансы недоступны"}</small>}
      {tab==="chips" && board?.mine && !rows.some(row=>row.id===board.mine?.id) &&
        <strong>{en?"You":"Вы"} · № {board.mine.place} · {signed(board.mine.profit)}</strong>}
      {!rows.length && <p className="note" role="status">{favorites?(en?"Star players in the league.":"Отметьте игроков звёздочкой в лиге."):
        tab==="chips"?disabled?null:board===undefined?t("Загрузка…"):board?(en?"Play a quick hand manually.":"Сыграйте раздачу вручную за быстрым столом."):null:
        tab==="season"?(en?"No duels this season.":"В этом сезоне ещё нет дуэлей."):(en?"Play a duel to get ranked.":"Сыграйте дуэль, чтобы получить место.")}</p>}
      {!!rows.length && <table>
        <thead><tr><th>№</th><th>{t("Игрок")}</th><th>{en?"Balance":"Баланс"}</th><th>{heading}</th><th/></tr></thead>
        <tbody>{rows.map(entry=>{
          const own=entry.id===view.me?.id || entry.id===board?.mine?.id;
          const followed=!!view.friends?.some(friend=>friend.id===entry.id);
          const balance=entry.balance??board?.balances[entry.id];
          const value=balance!=null?chips(balance):data===undefined?"…":"";
          return <tr key={entry.id} className={own?"mine":""}>
            <td data-place={entry.place}>{entry.place && entry.place<=3 && <Icon name="medal"/>}{entry.place}</td>
            <td className="player-cell">{own?<b className="rank-person"><MyAvatar/>{entry.name}</b>:<button className="rank-name rank-person" aria-haspopup="dialog" onClick={()=>select({...entry,balance})}><Avatar slot={entry.avatar??0}/>{entry.name}</button>}
              <span className="compact-record">{value && <span className="chip"/>} {value}</span></td>
            <td>{value}</td><td>{score(entry,tab)}</td>
            <td>{view.me && !own && !entry.guest && <button className="follow" aria-label={(en?"Follow ":"Следить за ")+entry.name} aria-pressed={followed}
              onClick={()=>send({type:"follow",id:entry.id,enabled:!followed})}><Icon name="star"/></button>}</td>
          </tr>;
        })}</tbody>
      </table>}
    </div>
  </>;
}
