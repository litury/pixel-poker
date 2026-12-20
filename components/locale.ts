"use client";
import {useSyncExternalStore} from "react";
import {currentLanguage,languageChoice} from "@/lib/language";

function subscribe(change:()=>void){
  window.addEventListener("pixel-language",change);
  window.addEventListener("languagechange",change);
  window.addEventListener("storage",change);
  return ()=>{
    window.removeEventListener("pixel-language",change);
    window.removeEventListener("languagechange",change);
    window.removeEventListener("storage",change);
  };
}
export function useLanguageChoice(){
  return useSyncExternalStore(subscribe,languageChoice,()=>"auto" as const);
}
const dictionary:Record<string,string>={
  "Старшая карта":"High card","Пара":"Pair","Две пары":"Two pair","Тройка":"Three of a kind","Стрит":"Straight","Флеш":"Flush",
  "Фулл-хаус":"Full house","Каре":"Four of a kind","Стрит-флеш":"Straight flush","Роял-флеш":"Royal flush",
  "Одномастная связка":"Suited connectors","Одномастные":"Suited","Разномастные":"Offsuit","Без вскрытия":"No showdown",
  "Флеш или стрит":"Flush or straight","Флеш-дро":"Flush draw","Стрит-дро":"Straight draw","Гатшот":"Gutshot",
  "За столом":"Table","Стеки в больших блайндах":"Stacks in big blinds","Таймер тренировки":"Practice timer",
  "15 секунд, без автопаса":"15 seconds, no auto-fold","Темп ботов":"Bot speed","Медленно":"Slow","Обычно":"Normal","Быстро":"Fast","По шагам":"Step by step",
  "Сдаться":"Resign","В лобби":"Lobby","Стол":"Table","Новый стол":"New table","Соперник":"Opponent","Далее":"Next",
  "Продолжить":"Continue","Пауза":"Pause","Ходы раздачи":"Hand log","Наблюдение":"Watching",
  "Варианты":"Options","Как считаем":"How it works","Для колла":"To call","Бесплатно":"Free","Допустимо":"Playable","Не советую":"Not advised",
  "Локальная модель":"Local model","Сдаться?":"Resign?","Начать заново?":"Start over?",
  "Язык":"Language","Анимации":"Animations","Четыре цвета мастей":"Four-color deck","Эффект ЭЛТ":"CRT effect","Вибрация":"Haptics",
  "Музыка и голос тренера":"Music and coach voice","Музыка":"Music","Эффекты":"Effects","Голос":"Voice",
  "Когда говорит тренер":"When to speak","Озвучка тренера":"Coach commentary","Только текст":"Text only",
  "Важные моменты":"Key moments","Каждый ход":"Every turn","Пример голоса":"Preview voice",
  "Голос тренера":"Coach voice","Включить голос":"Enable voice","Выключить голос":"Mute voice","Подсказки":"Hints",
  "Включите «Звук», чтобы услышать тренера.":"Turn on sound to hear the coach.","Увеличьте громкость голоса.":"Turn up the voice volume.",
  "Приватность":"Privacy","Статистика возвращений":"Returning players","Закрыть":"Close","Стол без подсказок":"Coaching disabled",
  "Игрок":"Player","Вперёд":"Next","Озвучить":"Play tip","Без имён и карманных карт":"Names and hole cards are hidden",
  "Ссылка не отправлена":"Could not share link","Тренер":"Coach","Подробные расчёты":"Show calculations",
  "До флопа важна позиция.":"Position matters before the flop.","Сравните цену колла с банком.":"Compare the call with the pot.",
  "Осталась одна карта. Пересчитайте ауты.":"One card left. Count your outs again.","Больше карт не будет. Оцените готовую руку.":"No more cards. Assess your final hand.",
  "Дуэль с тренером":"Coached duel",
  "раздач":"hands",
  "30 с на ход":"30s per turn",
  "Без Elo":"Unranked",
  "Оба игрока могут включить советы и автоход.":"Both players can use coaching and autoplay.",
  "Ваше имя":"Your name",
  "Топ-50":"Top 50",
  "Не удалось сохранить картинку":"Could not save image",
  "Ссылка скопирована":"Link copied",
  "Поделиться":"Share",
  "Копировать ссылку":"Copy link",
  "Сохранить картинку":"Save image",
  "Тренер · Лига":"League coach",
  "Без подсказок. Разбор после матча.":"No live advice. Review after the match.",
  "Совет":"Tips",
  "Автоход":"Autoplay",
  "Авто":"Auto",
  "Новый соперник":"New opponent",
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
const bots:Record<string,string>={"Шелл":"Shell","Сова":"Owl","Шарк":"Shark","Рик":"Rick","Фокс":"Fox"};
export function useText(){
  const en=useSyncExternalStore(subscribe,currentLanguage,()=>"ru" as const)==="en";
  function playerName(player:{name:string;isHuman:boolean}){
    if(!en || player.isHuman) return player.name;
    const [name,suffix]=player.name.split(" · ");
    return (bots[name]??name)+(suffix?" · Bot":"");
  }
  return {en,playerName,t:(text:string)=>en?dictionary[text]??text:text};
}
