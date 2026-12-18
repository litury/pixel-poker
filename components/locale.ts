"use client";
import {useSyncExternalStore} from "react";

function subscribe(change:()=>void){
  window.addEventListener("pixel-language",change);
  window.addEventListener("storage",change);
  return ()=>{
    window.removeEventListener("pixel-language",change);
    window.removeEventListener("storage",change);
  };
}
function english(){
  try{return localStorage.getItem("pixel-language")==="en";}catch{return false;}
}
export function changeLanguage(){
  try{
    localStorage.setItem("pixel-language",english()?"ru":"en");
    window.dispatchEvent(new Event("pixel-language"));
  }catch{return;}
}
const dictionary:Record<string,string>={
  "Играть с AI-тренером":"Play with AI coach","Дуэль онлайн":"Online duel","Раздача дня":"Daily hand",
  "Техасский холдем":"Texas Hold’em","Стол с друзьями":"Private table","Создать стол":"Create table",
  "Или введите код комнаты":"Or enter a room code","Войти":"Join","Рейтинг":"Rankings","Как играть?":"How to play",
  "Продолжить игру":"Resume","Следующая раздача":"Next hand","Новая серия":"New series","Пропустить ходы ботов":"Skip to results",
  "Ходит":"Acting:","Авточек":"Auto check","Автопас":"Auto fold","Назад":"Back","Макс":"Max",
  "Сброс":"Fold","Пас":"Fold","Колл":"Call","Ставка":"Bet","Рейз до":"Raise to","Рейз":"Raise","Чек":"Check","Олл-ин":"All-in",
  "Банк":"Pot","Ваш ход":"Your turn","Ход":"Turn","Вы":"You","МБ":"SB","ББ":"BB","Доля":"Share",
  "Префлоп":"Preflop","Флоп":"Flop","Тёрн":"Turn","Ривер":"River","Вскрытие":"Showdown",
  "Делёж":"Split","Победа":"Victory","Поражение":"Defeat","Без потерь":"Even","Ничья":"Draw",
  "Лобби":"Lobby","Рейтинг игроков":"Rankings","Дуэль 1 на 1":"Heads up","Сезон":"Season","Избранное":"Favorites",
  "Ваш рейтинг":"Rating","Лига":"League","Место":"Place","Без подсказок":"No coaching","Отменить поиск":"Cancel search",
  "Ещё дуэль":"Play again","Найти соперника":"Find opponent","Таблица лидеров":"Leaderboard","К дуэли":"Play a duel",
  "Имя в рейтинге":"Player name","Онлайн":"Online","В сети:":"Online:","Подключение…":"Connecting…",
  "Бронза":"Bronze","Серебро":"Silver","Золото":"Gold","Алмаз":"Diamond","Легенда":"Legend",
  "Считаю шансы…":"Calculating…","Включить тренера":"Enable coach","Эквити":"Equity","Ауты:":"Outs:",
  "Раздача завершена":"Hand complete","Вы сбросили":"You folded","Верный пас":"Good fold","Точный ход":"Best move",
  "Хороший ход":"Good move","Спорный ход":"Questionable move","Возможная ошибка":"Possible mistake",
  "Звук":"Sound","Настройки":"Settings","Профиль":"Profile","История":"History","Серия":"Series",
};
export function useText(){
  const en=useSyncExternalStore(subscribe,english,()=>false);
  return {en,t:(text:string)=>en?dictionary[text]??text:text};
}
