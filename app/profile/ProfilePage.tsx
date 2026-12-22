import { For, createSignal, Show } from "solid-js";
import { watch } from "@/client/reactivity";
import { MenuDock, HistoryButton, MenuLoading } from "@/components/menu";
import { LinkDevice } from "./LinkDevice";
import { Feedback } from "@/components/progress/Feedback";
import { ShareCard } from "@/components/sharing";
import { gamePlatform } from "@/lib/platform";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { selectPortrait, usePortrait, usePortraitSlot } from "@/components/platform/portrait";
import { PlayStats, usePlayerSummary, requestProgress } from "@/components/progress";
import { savedName } from "@/lib/room/identity";
import { BalanceStrip } from "../ProgressStrip";
import { cue } from "@/components/arcade/audio";
import { Disclosure, Icon, useArcade } from "@/components/arcade";
import { useText } from "@/components/locale";
import { Avatar } from "@/components/cards";
import { avatarCosts, badges, newProfile, readProfile, saveProfile, readPractice, trainingTip } from "@/lib/training";
const portraitsBySlot = ["Пика", "Бубна", "Трефа", "Черва", "Дама червей", "Король пик"];
const levels = ["6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const thresholds = [0, 25, 50, 75, 100, 125, 160, 200, 300];
function TrainingLevel(_props: {
  xp: number;
}) {
  const model = {
    get next() {
      return next();
    },
    get current() {
      return current();
    }
  };
  const next = () => thresholds.findIndex(cost => cost > _props.xp);
  const current = () => model.next < 0 ? levels.length - 1 : Math.max(0, model.next - 1);
  return <div class="training-level">
    <strong>{_props.xp} XP</strong>
    <div>{<For each={levels}>{(level, index) => <span aria-current={index() === model.current ? "step" : undefined} class={index() <= model.current ? "earned" : ""}>{level}</span>}</For>}</div>
    <small>{model.next < 0 ? "Туз · Высший уровень" : thresholds[model.next] - _props.xp + " XP до " + levels[model.next]}</small>
  </div>;
}
export default function ProfilePage() {
  const model = {
    get profile() {
      return profile();
    },
    get best() {
      return best();
    },
    get summary() {
      return summary();
    },
    get portrait() {
      return portrait();
    }
  };
  const arcadeState = useArcade();
  const textState = useText();
  const [ready, setReady] = createSignal(false);
  const [profile, setProfile] = createSignal(newProfile());
  const [light, setLight] = createSignal(0);
  const [best, record] = createSignal<number | null>(null);
  const [name, rename] = createSignal("");
  const summary = usePlayerSummary();
  const [visibility, setVisibility] = createSignal<"idle" | "saving" | "error">("idle");
  async function togglePrivacyAsync() {
    setVisibility("saving");
    try {
      await requestProgress({
        privateProfile: !model.summary?.privateProfile
      });
      setVisibility("idle");
    } catch {
      setVisibility("error");
    }
    window.dispatchEvent(new Event("pixel-progress-changed"));
  }
  const [portraits, showPortraits] = createSignal(false);
  const portrait = usePortrait();
  const slot = usePortraitSlot();
  const goals = () => Number(model.profile.today >= 5) + Number(model.profile.todayWins >= 2);
  watch(() => [], () => {
    function refresh() {
      setProfile(readProfile());
      setLight(Number(document.documentElement.dataset.light) || 0);
      rename(savedName());
      record(readPractice().best);
      setReady(true);
    }
    const frame = requestAnimationFrame(refresh);
    let midnight: ReturnType<typeof setTimeout>;
    function scheduleRefresh() {
      midnight = setTimeout(() => {
        refresh();
        scheduleRefresh();
      }, 86400000 - Date.now() % 86400000 + 100);
    }
    scheduleRefresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("pixel-training-updated", refresh);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(midnight);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pixel-training-updated", refresh);
    };
  });
  function choose(_avatar: number) {
    const next = {
      ...readProfile(),
      avatar: _avatar
    };
    if (next.xp < avatarCosts[_avatar] && _avatar !== slot()) return;
    cue("avatar");
    setProfile(next);
    saveProfile(next);
    selectPortrait(model.portrait?.account, true, _avatar);
    showPortraits(false);
  }
  const contentView = () => {
    if (!ready()) return <MenuLoading label="Профиль" />;
    const focus = () => trainingTip(model.profile.reviews);
    return <main class="lab league profile">
    <section class="frame">
      <div class="duel-nav desktop-return"><a href="/"><Icon name="back" />Лобби</a><a href="/ranking">Мой рейтинг<Icon name="arrow" /></a></div>
      <div class="profile-id">
        <button aria-label={textState.en ? "Choose avatar" : "Выбрать аватар"} aria-expanded={portraits()} aria-controls="portraits" onClick={() => showPortraits(!portraits())}><MyAvatar /><svg class="portrait-edit" aria-hidden viewBox="0 0 16 16" fill="currentColor"><path d="M2 10h2V8h2V6h2V4h2v2h2v2h-2v2H8v2H6v2H2zM11 3V1h2v2h2v2h-2v1h-1V4h-1z" /></svg></button>
        <div><h1>{model.portrait?.name || model.summary?.name || name() || "Игрок"}</h1><TrainingLevel xp={model.profile.xp} /></div>
      </div>
      <div id="portraits" hidden={!portraits()}>
        {portraits() && <div class="skins portrait-options">
          {model.portrait && <button aria-label={model.portrait.label} aria-pressed={!model.portrait.manual} onClick={() => {
              if (model.portrait) selectPortrait(model.portrait.account, false);
              showPortraits(false);
              cue("avatar");
            }}><MyAvatar preview /><small>{model.portrait.label}</small></button>}
          {<For each={avatarCosts}>{(xp, index) => <Show when={model.profile.xp >= xp || slot() === index()}><button aria-label={textState.en ? ["Spade", "Diamond", "Club", "Heart", "Queen of hearts", "King of spades"][index()] : portraitsBySlot[index()]} aria-pressed={(!model.portrait || model.portrait.manual) && slot() === index()} onClick={() => choose(index())}>
            <Avatar slot={index()} />
          </button></Show>}</For>}
        </div>}
        {avatarCosts.some(cost => cost > model.profile.xp) && <small>{textState.en ? "Next avatar: " : "Следующий аватар: "}{avatarCosts.find(cost => cost > model.profile.xp)} XP</small>}
      </div>
      <BalanceStrip progress={model.summary} />
      {focus() && <p>Совет тренера: {focus()?.text}</p>}
      <div class="paired-actions"><a href="/solo" class="key gold">С ботами</a><HistoryButton /></div>
      <div class="profile-list">
      <Show keyed when={String(model.summary?.name)}>{_key => <PlayStats />}</Show>
      {gamePlatform() !== "yandex" && <LinkDevice />}
      {gamePlatform() !== "yandex" && <Feedback />}
      <Disclosure label="Тренировки" icon="chart">
      <div class="training-score">
        {model.profile.hands ? <><small>Итог тренировок · фишки</small>
        <strong>{model.profile.net > 0 ? "+" : ""}{model.profile.net.toLocaleString("ru-RU")}</strong>
        <span>Раздач: {model.profile.hands} · Побед: {model.profile.wins}</span></> : <><b>Первая тренировка</b><small>Сыграйте раздачу с подсказками тренера</small></>}
      </div>
        <p>{model.best == null ? "Завершите серию из 10 раздач, чтобы увидеть рекорд." : <>Рекорд серии: <b>{model.best > 0 ? "+" : ""}{model.best} фишек</b></>}</p>
        {model.best != null && model.best > 0 && <ShareCard title={textState.en?"Practice record":"Рекорд тренировки"} detail={"+"+model.best+(textState.en?" chips in 10 hands":" фишек за 10 раздач")} path="/solo" />}
        <p>Итог учитывает выигранные и проигранные фишки без пополнений.</p>
        <p>{textState.en ? "Practice does not affect Elo. Sync progress in My account." : "Тренировки не влияют на Elo. Сверить прогресс можно в разделе «Мой аккаунт»."}</p>
        {focus() && <p>Возможных ошибок на выбранном этапе: {focus()?.missed} из {focus()?.total}.</p>}
      </Disclosure>
      <Disclosure label="Задания дня" icon="sun" count={goals() + "/2"}>
      {<For each={[[5, model.profile.today, "Сыграть 5 раздач"], [2, model.profile.todayWins, "Выиграть 2 раздачи"]]}>{([goal, count, title]) => <div>
          <div class="flex justify-between">{title}<span>{count >= goal ? <Icon name="check" /> : count + "/" + goal}</span></div>
          <progress aria-label={String(title)} max={goal} value={count} />
        </div>}</For>}
      <p>{goals() === 2 ? "Оба задания выполнены · +50 XP" : "За задание +25 XP · Сегодня +" + goals() * 25 + " XP за задания"}</p>
      <p>Только тренировки вручную. За раздачу +5 XP, за победу ещё +5 XP.</p>
      {goals() < 2 && <a class="small-link" href="/solo"><Icon name="cards" />За тренировочный стол</a>}
      <small>Новые задания в 00:00 UTC</small></Disclosure>
      <Disclosure label="Достижения" icon="medal" count={model.profile.earned.length + "/" + badges.length}>
      <div class="badges">{<For each={badges}>{(title, index) => {
                  const earned = () => model.profile.earned.includes(index());
                  const symbols = ["star", "chart", "cards", "user", "medal", "trophy", "duel"] as const;
                  return <Show keyed when={String(title)}>{_key => <span class={earned() ? "unlocked" : ""} aria-label={title + (earned() ? " получено" : " закрыто")}><Icon name={symbols[index()]} />{title}</span>}</Show>;
                }}</For>}</div>
      </Disclosure>
      <Disclosure label={textState.en ? "Table lighting" : "Освещение стола"} icon="sun">
      <div class="table-lights">{<For each={["Озеро", "Сумерки", "Полярная ночь"]}>{(label, index) => {
                  const locked = () => model.profile.earned.length < index();
                  return <button disabled={locked()} aria-pressed={light() === index()} onClick={() => {
                    setLight(index());
                    document.documentElement.dataset.light = String(index());
                    try {
                      localStorage.setItem("pixel-light", String(index()));
                    } catch {}
                    cue("avatar");
                  }}><i />{label}{locked() && <small>{index() === 1 ? "1 награда" : "2 награды"}</small>}</button>;
                }}</For>}</div>
      </Disclosure>
      <Disclosure label={textState.t("Приватность")} icon="lock">
        {model.portrait && <p>{textState.en ? "While in the league, your platform, name and photo may appear in rankings and friends lists." : "Пока вы в лиге, другие игроки могут видеть вашу платформу, имя и фото в рейтинге и списке друзей."}</p>}
        <p>{textState.en ? "Daily counters exclude names, cards and IDs. Online stats are saved to your account without cards." : "В общих счётчиках нет имён, карт и ID. Статистика онлайн-игр хранится в аккаунте без карт."}</p>
        {(model.summary?.premium || model.summary?.privateProfile) && gamePlatform() !== "yandex" && <button class="setting" disabled={visibility() === "saving"} aria-pressed={!!model.summary?.privateProfile} onClick={togglePrivacyAsync}>
          <span>{textState.en ? "Hide from rankings" : "Скрыть из рейтингов"}</span><span class="lever" aria-hidden />
        </button>}
        {visibility() === "error" && <p role="alert">{textState.en ? "Could not save setting" : "Не удалось сохранить настройку"}</p>}
        <p>{model.summary?.privateProfile ? textState.en ? "Hidden from rankings. Players at your table still see you." : "Профиль скрыт из рейтингов. За столом вас по-прежнему видно." : textState.en ? "Your nickname, balance and manual profit are public. Style appears after 50 manual hands in one mode." : "Ник, баланс и прибыль за ручную игру открыты. Стиль появится после 50 ручных раздач в одном режиме."}</p>
        <button class="setting" disabled={navigator.doNotTrack === "1" && !arcadeState.options.analytics} aria-pressed={arcadeState.options.analytics} onClick={() => arcadeState.toggle("analytics")}>
          {textState.t("Статистика возвращений")}<span class="lever" aria-hidden />
        </button>
        <p>{textState.en ? "A random ID links visits, game events and time to first move. Turning this off removes the ID, not past data." : "Случайный ID связывает визиты, игровые события и время до первого хода. Отключение удаляет ID с устройства, но не прошлые данные."}</p>
        {navigator.doNotTrack === "1" && <p>{textState.en ? "Do Not Track is on." : "Включён Do Not Track."}</p>}
      </Disclosure>
      </div>
    </section>
    <MenuDock><a class="key" href="/ranking"><Icon name="trophy" />Рейтинг</a></MenuDock>
  </main>;
  };
  return <>{contentView()}</>;
}
