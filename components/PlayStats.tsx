"use client";
import {useState} from "react";
import {useProgress} from "./useProgress";
import {useText} from "./locale";
import {Disclosure,Segments} from "./arcade";
import {playStyle,type Comparison,type Counts} from "@/lib/room/playStats";

type Style=NonNullable<ReturnType<typeof playStyle>>;
const icons={
  guard:["Осторожный","Cautious","M2 1h8v6H9v2H7v2H5V9H3V7H2zM4 3v3h1V3z"],
  bolt:["Агрессивный","Aggressive","M6 0h4L7 5h4L3 12l2-5H1z"],
  fire:["Активный","Active","M5 0h2v3h2v3h1V4h1v5H9v2H3V9H1V5h2v2h1V4h1z"],
  target:["Избирательный","Selective","M3 1h6v2h2v6H9v2H3V9H1V3h2zM3 3v6h6V3zM5 5h2v2H5z"],
  balance:["Сбалансированный","Balanced","M5 1h2v2h5v2h-1v2h1v2H8V7h1V5H7v5h2v1H3v-1h2V5H3v2h1v2H0V7h1V5H0V3h5z"],
};

function Badge({style}:{style:Style}){
  const {en}=useText();
  const [label,english,path]=icons[style];
  return <span className="play-style"><svg width="22" height="22" viewBox="0 0 12 12" aria-hidden><path fill="currentColor" fillRule="evenodd" d={path}/></svg>{en?english:label}</span>;
}

export function PublicStyle({id}:{id:string}){
  const {en}=useText();
  const report=useProgress<{style?:Style;stats?:Counts & {mode:string}}>({publicStyle:id});
  const stats=report?.stats;
  return <Disclosure label={en?"Manual play":"Игра вручную"} icon="chart">
    {stats?<>
      <div className="public-style">{stats.mode==="quick"?(en?"Quick table":"Быстрый стол"):(en?"Duels":"Дуэли")} · {stats.hands} {report?.style && <Badge style={report.style}/>}</div>
      <dl className="progress-rows">{metrics.map(([key,label,english])=><div key={key}>
        <dt>{en?english:label}</dt><dd>{key==="wins" && stats.shows<10?stats.wins+"/"+stats.shows:rate(stats,key)}</dd>
      </div>)}</dl>
    </>:<p>{report===undefined?"…":report===null?(en?"Unavailable":"Недоступно"):(en?"Visible after 50 manual hands in one mode.":"Нужно 50 раздач вручную в одном режиме.")}</p>}
  </Disclosure>;
}

const metrics=[
  ["folds","Пас до флопа","Preflop fold"],
  ["entries","Вход в банк","Voluntary entry"],
  ["raises","Рейз до флопа","Preflop raise"],
  ["wins","Взяли банк или долю на вскрытии","Won or split at showdown"],
  ["steals","Победы без вскрытия","Uncontested wins"],
] as const;
function rate(stats:Counts|null|undefined,key:typeof metrics[number][0]){
  if(!stats) return "…";
  const total=key==="wins"?stats.shows:stats.hands;
  return total>=10?Math.round(stats[key]*100/total)+"%":"…";
}

function ComparisonTable(){
  const {en}=useText();
  const data=useProgress<Comparison[]>({comparison:true});
  const [table,choose]=useState(0);
  const [control,select]=useState(0);
  const mode=table?"duel":"quick";
  const row=data?.find(item=>item.mode===mode && item.automatic===!!control);
  const style=!control && row?.mine && playStyle(row.mine,mode);
  if(data===null) return <p role="alert">{en?"Stats unavailable":"Статистика недоступна"}</p>;
  if(!data) return <p role="status">{en?"Loading…":"Загрузка…"}</p>;
  return <div className="play-comparison">
    <Segments label={en?"Table":"Стол"} labels={en?["Quick table","Duels"]:["Быстрый стол","Дуэли"]} index={table} select={choose}/>
    <Segments label={en?"Controls":"Управление"} labels={en?["Manual","Autoplay"]:["Вручную","Автоход"]} index={control} select={select}/>
    {style && <Badge style={style}/>}
    {!row?<p role="status">{en?"No hands yet for this mode.":"В этом режиме пока нет раздач для сравнения."}</p>:
    <table><thead><tr><th>{en?"Hands":"Раздачи"}</th><th>{en?"You":"Вы"}</th><th>{en?"All":"Все"}</th></tr></thead>
      <tbody><tr><td>{en?"Total":"Всего"}</td><td>{row?.mine?.hands??0}</td><td>{row?.everyone?.hands??"…"}</td></tr>
        {metrics.map(([key,label,english])=><tr key={key}><td>{en?english:label}</td><td>{rate(row?.mine,key)}</td><td>{rate(row?.everyone,key)}</td></tr>)}
      </tbody></table>}
    {!control && !style && <p>{en?"Play 50 manual hands to reveal your style.":"Стиль появится после 50 раздач вручную."}</p>}
    {row && <Disclosure label={en?"How it works":"Как считаем"} icon="info">
      <p>{en?"Rates from 10 hands or showdowns. Global: 200 hands by 10 players. Bots and forced actions excluded.":"Проценты от 10 раздач или вскрытий. Для общего сравнения нужно 200 раздач и 10 игроков. Боты и вынужденные ходы не учитываются."}</p>
    </Disclosure>}
  </div>;
}

export function PlayStats(){
  const [open,toggle]=useState(false);
  const {en}=useText();
  return <Disclosure label={en?"Online play style":"Стиль игры онлайн"} icon="chart" open={open} onToggle={()=>toggle(!open)}>
    {open && <ComparisonTable/>}
  </Disclosure>;
}
