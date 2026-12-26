import {execFileSync} from "node:child_process";
import {mkdtemp,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import pg from "pg";

const query=`
WITH calendar AS (
  SELECT (now() AT TIME ZONE 'UTC')::date AS today
), days AS (
  SELECT today-offset_day AS day,offset_day AS age
  FROM calendar CROSS JOIN generate_series(0,29) AS offset_day
), totals AS (
  SELECT day, age, count(DISTINCT visitor) AS active,
    count(*) FILTER (WHERE event='solo_start') AS players,
    sum(hits) FILTER (WHERE event='hand_end') AS hands,
    count(*) FILTER (WHERE event='hand_end' AND hits>=2) AS repeat,
    round(sum(total_ms)::numeric/nullif(sum(timed),0)/1000,1) AS seconds,
    sum(hits) FILTER (WHERE event='coach_detail') AS advice,
    sum(hits) FILTER (WHERE event='queue') AS searches,
    sum(hits) FILTER (WHERE event='duel') AS starts,
    sum(hits) FILTER (WHERE event='duel_end') AS finishes
  FROM days LEFT JOIN poker_metrics USING(day) GROUP BY day,age
)
SELECT json_agg(summary ORDER BY age) AS report FROM (
  SELECT totals.*, COALESCE(counters,'{}'::jsonb) AS counters, browsers, CASE WHEN age>1 THEN d1 END AS returned1,
    CASE WHEN age>7 THEN d7 END AS returned7,
    chips.credits,chips.played, waits.wait_ms, waits.samples,
    CASE WHEN age=0 THEN (SELECT count(*) FROM poker_wallet_discrepancies) END AS discrepancies
  FROM totals LEFT JOIN poker_retention ON cohort=day
  LEFT JOIN (
    SELECT day,jsonb_object_agg(platform||':'||event,hits) AS counters
    FROM poker_daily WHERE day>=(SELECT today-29 FROM calendar) GROUP BY day
  ) daily USING(day)
  LEFT JOIN (
    SELECT day,sum(total_ms) AS wait_ms,sum(timed) AS samples
    FROM poker_counters WHERE event='table_wait' AND day>=(SELECT today-29 FROM calendar) GROUP BY day
  ) waits USING(day)
  LEFT JOIN (
    SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
      sum(amount) FILTER(WHERE kind NOT IN ('auto','manual')) credits,
      sum(amount) FILTER(WHERE kind IN ('auto','manual')) played
    FROM poker_chip_log WHERE created_at>=date_trunc('day',now(),'UTC')-interval '29 days' GROUP BY 1
  ) chips USING(day)
) AS summary`;

async function loadReport(){
  if(!process.env.DATABASE_URL){
    return JSON.parse(execFileSync("docker",["exec","pixel-poker-local-db","psql","-XAt","-U","poker","-d","poker","-c",query],{encoding:"utf8"}));
  }
  const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
  await client.connect();
  try {return (await client.query(query)).rows[0].report;}
  finally {await client.end();}
}

const days=await loadReport();
const sum=key=>days.reduce((total,row)=>total+Number(row[key]??0),0);
const platforms=["web","telegram","vk","android","ios"];
const count=(row,event,hosts=platforms)=>hosts.reduce((total,host)=>total+(row.counters[host+":"+event]??0),0);
const total=(event,hosts)=>days.reduce((value,row)=>value+count(row,event,hosts),0);
const ratio=(part,base)=>base?Math.round(part*100/base)+"%":"Нет данных";
const sources={bot:"Бот",channel:"Канал",stickers:"Пост со стикерами",share:"Пересылки",ad_01:"Реклама 01",ad_02:"Реклама 02",ad_03:"Реклама 03",ad_04:"Реклама 04",ad_05:"Реклама 05"};
const general=[
  ["Восстановления / обрывы",ratio(total("link_restored"),total("link_lost"))],
  ["Ожидание первой раздачи",sum("samples")?(sum("wait_ms")/1000/sum("samples")).toFixed(1)+" с":"Нет данных"],
  ["Раздач на посадку",total("table_session")?(total("table_hand")/total("table_session")).toFixed(1):"Нет данных"],
  ["Доля ручных ходов",ratio(total("manual_action"),total("manual_action")+total("auto_action"))],
  ["Выходы после паса / пасы",ratio(total("fold_exit"),total("table_fold"))],
  ["Запуски",total("visit")],["Раздачи с ботами",total("hand_end")],
  ["Раздачи в комнатах",total("room_hand",["server"])],["Раздачи Лиги",total("league_hand",["server"])],
  ["Дуэли начаты",total("match_start",["server"])],["Дуэли завершены",total("match_end",["server"])],
  ["Тайм-ауты Лиги",total("match_timeout",["server"])],["Тайм-ауты комнат",total("room_timeout",["server"])],
];
const events={visit:"Запуски",solo_start:"Тренировки",quick_click:"Быстрый стол",first_cards:"Первые карты",
  link_lost:"Обрывы связи",link_restored:"Восстановления связи",table_session:"Посадки",table_hand:"Раздачи быстрого стола",
  manual_action:"Ручные ходы",auto_action:"Автоходы",table_fold:"Пасы",fold_exit:"Выходы после паса",
  first_action:"Первые ручные ходы",first_hand_end:"Завершили первую раздачу",second_hand_start:"Начали вторую раздачу",
  tutorial_skip:"Пропустили урок",tutorial_complete:"Завершили урок",hand_end:"Раздачи с ботами",solo_win:"В плюсе",
  skip:"Пропуски",coach_detail:"Разборы",voice_on:"Включения голоса",queue:"Поиски",invite_start:"Нажатия «Пригласить»",
  invite_copy:"Копии ссылок",private_open:"Открытия частных столов",private_join:"Заняли место за частным столом",
  share_start:"Нажатия «Поделиться»",client_error:"Сбои интерфейса"};
const retention=key=>{
  const mature=days.filter(row=>row[key]!=null);
  const base=mature.reduce((total,row)=>total+row.browsers,0);
  return base?Math.round(sum(key)*100/base)+"% ("+sum(key)+"/"+base+")":"—";
};
const cards=[
  ["Активных сегодня",days[0].active],
  ["Раздач в выборке",sum("hands")],
  ["Вернулись D1",retention("returned1")],
  ["Вернулись D7",retention("returned7")],
];
const peak=Math.max(1,...days.map(row=>row.active));
const html=`<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pixel Poker · Аналитика</title>
<style>
body{background:#11132c;color:#fff4db;font:16px/1.5 system-ui;margin:4vw auto;padding:0 4vw;max-width:1120px}
h1,b{color:#ffe18a}p,th{color:#bfc7de}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
article,main{background:#202443;border-radius:12px;padding:16px}b{display:block;font-size:23px}
main{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:9px;border-bottom:1px solid #ffffff20;white-space:nowrap}
tr:hover{background:#ffffff08}td:nth-child(2){background:linear-gradient(to right,#77f9d136 var(--fill),transparent var(--fill))}
</style><h1>Pixel Poker · 30 дней</h1>
<p>Снимок на ${new Date().toISOString().slice(0,16).replace("T"," ")} UTC. Счётчики событий, не уникальные игроки.</p>
<section>${general.map(([label,value])=>`<article>${label}<b>${value}</b></article>`).join("")}</section>
<h2>Фишки</h2>
<section>
  <article>Начислено фишек<b>${sum("credits")}</b></article>
  <article>За столами<b>${sum("played")}</b></article>
  <article>Балансы с расхождением<b>${days[0].discrepancies}</b></article>
</section>
<h2>Источники запусков</h2>
<main><table><thead><tr><th>Источник</th><th>Запуски</th><th>С ручным ходом</th><th>Доля</th></tr></thead>
<tbody>${Object.entries({...sources,vk_button:"VK · Кнопка",vk_post:"VK · Посты",vk_clip:"VK · Клипы"}).map(([source,label])=>{
  const platform=source.startsWith("vk_")?"web":"telegram";
  const launches=total("launch_"+source,[platform]);
  const moves=total("move_"+source,[platform]);
  return `<tr><td>${label}</td><td>${launches}</td><td>${moves}</td><td>${launches?Math.round(moves*100/launches)+"%":"Нет данных"}</td></tr>`;
}).join("")}</tbody></table></main>
<p>Telegram: startapp. Ссылки из VK на сайт: src. Первый ручной ход считается один раз за запуск, включая онлайн. Это не число уникальных игроков.</p>
<h2>События браузеров</h2>
<main><table><thead><tr><th>Событие</th><th>Web</th><th>Telegram</th><th>VK</th><th>Android</th><th>iOS</th></tr></thead>
<tbody>${Object.entries(events).map(([event,label])=>`<tr><td>${label}</td>${platforms.map(host=>`<td>${total(event,[host])}</td>`).join("")}</tr>`).join("")}</tbody></table></main>
<p>Браузеры с Do Not Track не отправляют события. Итоги комнат и Лиги считает сервер.</p>
<h2>Добровольная выборка по ID браузера</h2>
<section>${cards.map(([label,value])=>`<article>${label}<b>${value}</b></article>`).join("")}</section>
<p>${sum("active")?"Активные — браузеры хотя бы с одним событием за день.":"В выборке пока нет событий."}
D1 и D7 — возврат ровно через 1 и 7 дней после первого визита. Учитываются только полные дни.</p>
<main><table><thead><tr>${["Дата","Активные","За столом","Первый ход, с","Раздач","2+ раздачи","Разборы","Поиск","Входы в дуэль","Итоги дуэли"].map(title=>"<th>"+title+"</th>").join("")}</tr></thead>
<tbody>${days.map(row=>`<tr><td>${row.day}</td><td style="--fill:${row.active/peak*100}%">${row.active}</td>
<td>${row.players}</td><td>${row.seconds??"—"}</td>${["hands","repeat","advice","searches","starts","finishes"].map(key=>"<td>"+(row[key]??0)+"</td>").join("")}</tr>`).join("")}</tbody></table></main>
<p>«За столом» — браузеры, начавшие тренировку. «2+ раздачи» — браузеры, завершившие хотя бы две раздачи за день. Время до хода — среднее с учётом ожидания ботов. Разборы — открытия совета. Поиск, входы и итоги считаются по событиям, а не по уникальным матчам.</p></html>`;
const file=join(await mkdtemp(join(tmpdir(),"pixel-poker-")),"dashboard.html");
await writeFile(file,html,{mode:0o600});
console.log(file);
