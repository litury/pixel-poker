import { profileMessages } from "./profileMessages";
import { For, createSignal, Show } from "solid-js";
import { watch } from "@/client/reactivity";
import { MenuDock, HistoryButton, MenuLoading } from "@/components/menu";
import { LinkDevice } from "./LinkDevice";
import { Feedback } from "@/components/progress/Feedback";
import { ShareCard } from "@/components/sharing";
import { gamePlatform } from "@/lib/platform";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { usePortrait } from "@/components/platform/portrait";
import { PlayStats, usePlayerSummary } from "@/components/progress";
import { BalanceStrip } from "../ProgressStrip";
import { cue } from "@/components/arcade/audio";
import { Disclosure, Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
import { badges, newProfile, readProfile, readPractice, trainingTip } from "@/lib/training";
const levels = ["6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const thresholds = [0, 25, 50, 75, 100, 125, 160, 200, 300];
function TrainingLevel(_props: {
  xp: number;
}) {
  const textState = useText();
  const copy = () => textState.messages(profileMessages);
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
    <small>{model.next < 0 ? copy().ace : thresholds[model.next] - _props.xp + copy().until + levels[model.next]}</small>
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
  const textState = useText();
  const copy = () => textState.messages(profileMessages);
  const [ready, setReady] = createSignal(false);
  const [profile, setProfile] = createSignal(newProfile());
  const [light, setLight] = createSignal(0);
  const [best, record] = createSignal<number | null>(null);
  const summary = usePlayerSummary();
  const portrait = usePortrait();
  const goals = () => Number(model.profile.today >= 5) + Number(model.profile.todayWins >= 2);
  watch(() => [], () => {
    function refresh() {
      setProfile(readProfile());
      setLight(Number(document.documentElement.dataset.light) || 0);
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
  const contentView = () => {
    if (!ready()) return <MenuLoading label={copy().profile} />;
    const focus = () => trainingTip(model.profile.reviews);
    return <main class="lab league profile">
    <section class="frame">
      <div class="duel-nav desktop-return"><a href="/"><Icon name="back" />{copy().lobby}</a><a href="/ranking">{copy().rank}<Icon name="arrow" /></a></div>
      <div class="profile-id">
        <MyAvatar />
        <div><h1>{model.portrait?.name || model.summary?.name || copy().player}</h1><TrainingLevel xp={model.profile.xp} /></div>
      </div>
      <BalanceStrip progress={model.summary} />
      {focus() && <p>{copy().tip} {textState.t(focus()?.text ?? "")}</p>}
      <div class="paired-actions"><a href="/solo" class="key gold">{copy().practice}</a><HistoryButton /></div>
      <div class="profile-list">
      <Show keyed when={String(model.summary?.name)}>{_key => <PlayStats />}</Show>
      {gamePlatform() !== "yandex" && <LinkDevice />}
      {gamePlatform() !== "yandex" && <Feedback />}
      <Disclosure label={textState.en?"Privacy":"Конфиденциальность"} icon="lock">
        <p>{textState.en?"Players see a game alias, character, platform and results. Social names and photos are not shared by default.":"Игроки видят псевдоним, персонажа, платформу и результаты. Имя и фото из соцсетей по умолчанию не публикуются."}</p>
        <p>{textState.en?"We use a platform ID or device token to save progress. We count launches by day, platform and game version without a visitor ID. Settings and replays stay on your device.":"Для входа и сохранения прогресса используем ID площадки или ключ устройства. Считаем запуски по дням, платформам и версиям игры без ID посетителя. Настройки и повторы хранятся на устройстве."}</p>
        <p>{textState.en?"Use My account to request deletion. Backups expire separately.":"Запросить удаление можно в разделе «Мой аккаунт». Резервные копии удаляются отдельно по сроку хранения."}</p>
      </Disclosure>
      <Disclosure label={textState.en?"Terms of play":"Правила использования"} icon="info">
        <p>{textState.en?"Chips and ratings track game progress. Do not trade them, impersonate other players, exploit bugs or interfere with games.":"Фишки и рейтинг отражают прогресс в игре. Не продавайте их, не выдавайте себя за других, не используйте ошибки игры и не мешайте другим участникам."}</p>
        <p>{textState.en?"Coach suggestions are estimates. Report problems through Feedback.":"Советы тренера основаны на оценках и не гарантируют победу. О проблемах сообщайте через обратную связь."}</p>
      </Disclosure>
      <Disclosure label={copy().training} icon="chart">
      <div class="training-score">
        {model.profile.hands ? <><small>{copy().net}</small>
        <strong>{model.profile.net > 0 ? "+" : ""}{model.profile.net.toLocaleString("ru-RU")}</strong>
        <span>{copy().hands} {model.profile.hands} · {copy().wins} {model.profile.wins}</span></> : <><b>{copy().first}</b><small>{copy().play}</small></>}
      </div>
        <p>{model.best == null ? copy().record : <>{copy().best} <b>{model.best > 0 ? "+" : ""}{model.best} {copy().chips}</b></>}</p>
        {model.best != null && model.best > 0 && <ShareCard title={textState.en?"Practice record":"Рекорд тренировки"} detail={"+"+model.best+(textState.en?" chips in 10 hands":" фишек за 10 раздач")} path="/solo" />}
        <p>{copy().explain}</p>
        <p>{textState.en ? "Practice does not affect Elo. Sync progress in My account." : "Тренировки не влияют на Elo. Сверить прогресс можно в разделе «Мой аккаунт»."}</p>
        {focus() && <p>{copy().errors} {focus()?.missed} {copy().of} {focus()?.total}.</p>}
      </Disclosure>
      <Disclosure label={copy().goals} icon="sun" count={goals() + "/2"}>
      {<For each={[[5, model.profile.today, copy().five], [2, model.profile.todayWins, copy().two]]}>{([goal, count, title]) => <div>
          <div class="flex justify-between">{title}<span>{count >= goal ? <Icon name="check" /> : count + "/" + goal}</span></div>
          <progress aria-label={String(title)} max={goal} value={count} />
        </div>}</For>}
      <p>{goals() === 2 ? copy().done : copy().goal + goals() * 25 + copy().bonus}</p>
      <p>{copy().manual}</p>
      {goals() < 2 && <a class="small-link" href="/solo"><Icon name="cards" />{copy().start}</a>}
      <small>{copy().reset}</small></Disclosure>
      <Disclosure label={copy().awards} icon="medal" count={model.profile.earned.length + "/" + badges.length}>
      <div class="badges">{<For each={badges}>{(title, index) => {
                  const earned = () => model.profile.earned.includes(index());
                  const symbols = ["star", "chart", "cards", "user", "medal", "trophy", "duel"] as const;
                  return <Show keyed when={String(title)}>{_key => <span class={earned() ? "unlocked" : ""} aria-label={textState.t(title) + (earned() ? copy().earned : copy().locked)}><Icon name={symbols[index()]} />{textState.t(title)}</span>}</Show>;
                }}</For>}</div>
      </Disclosure>
      <Disclosure label={textState.en ? "Table lighting" : "Освещение стола"} icon="sun">
      <div class="table-lights">{<For each={[copy().lake, copy().dusk, copy().night]}>{(label, index) => {
                  const locked = () => model.profile.earned.length < index();
                  return <button disabled={locked()} aria-pressed={light() === index() ? "true" : "false"} onClick={() => {
                    setLight(index());
                    document.documentElement.dataset.light = String(index());
                    try {
                      localStorage.setItem("pixel-light", String(index()));
                    } catch {}
                    cue("avatar");
                  }}><i />{label}{locked() && <small>{index() === 1 ? copy().one : copy().pair}</small>}</button>;
                }}</For>}</div>
      </Disclosure>
      </div>
    </section>
    <MenuDock><a class="key" href="/ranking"><Icon name="trophy" />{copy().ranking}</a></MenuDock>
  </main>;
  };
  return <>{contentView()}</>;
}
