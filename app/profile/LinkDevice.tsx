import { watch } from "@/client/reactivity";
import { createSignal } from "solid-js";
import { Disclosure } from "@/components/arcade";
import { loginProof } from "@/components/platform/host";
import { playerToken } from "@/lib/room/identity";
import { readPractice, readProfile, savePractice, saveProfile } from "@/lib/training";
export function LinkDevice() {
  const [code, show] = createSignal("");
  const [input, edit] = createSignal("");
  const [status, notify] = createSignal("");
  const [busy, wait] = createSignal(false);
  watch(() => [code()], () => {
    if (!code()) return;
    const timer = setTimeout(() => show(""), 300000);
    return () => clearTimeout(timer);
  });
  async function submit(action: "issue" | "redeem") {
    wait(true);
    notify("");
    show("");
    try {
      const response = await fetch("/api/account/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...loginProof(playerToken()),
          action,
          code: input().trim().toLowerCase()
        })
      });
      if (!response.ok) return notify(response.status === 409 ? "На этом устройстве уже есть сетевой аккаунт." : response.status === 410 ? "Код неверный или устарел." : "Не удалось подтвердить вход.");
      if (action === "issue") show((await response.json()).code);else {
        edit("");
        window.dispatchEvent(new Event("pixel-account-linked"));
        notify("Устройство подключено.");
      }
    } catch {
      notify("Нет связи с сервером.");
    } finally {
      wait(false);
    }
  }
  async function transfer(action: "save" | "read") {
    const profile = readProfile();
    if (action === "save" && !profile.hands) return notify("Сначала сыграйте тренировочную раздачу.");
    wait(true);
    notify("");
    try {
      const data = action === "save" ? {
        profile,
        series: readPractice()
      } : {};
      const response = await fetch("/api/training", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...loginProof(playerToken()),
          action,
          ...data
        })
      });
      if (response.status === 403) return notify("Сначала получите код или подключите устройство.");
      if (response.status === 404) return notify("В аккаунте пока нет тренировок.");
      if (response.status === 409) return notify("В аккаунте уже столько же раздач или больше.");
      if (!response.ok) return notify("Не удалось перенести статистику.");
      if (action === "save") return notify("Статистика сохранена в аккаунте.");
      const saved = await response.json();
      if (saved.profile.hands <= readProfile().hands) return notify("На устройстве уже столько же раздач или больше.");
      saveProfile(saved.profile);
      savePractice(saved.series);
      window.dispatchEvent(new Event("pixel-training-updated"));
      notify(readProfile().hands === saved.profile.hands ? "Статистика загружена." : "Не удалось записать статистику на устройство.");
    } catch {
      notify("Нет связи с сервером.");
    } finally {
      wait(false);
    }
  }
  return <Disclosure label="Связать устройства" icon="lock">
    <p>Рейтинг и друзья общие для всех подключённых устройств.</p>
    <button class="key" disabled={busy()} onClick={() => submit("issue")}>Получить код</button>
    {code() && <><p>Код действует 5 минут. Никому его не сообщайте: он даёт доступ к аккаунту.</p><code style={{
        "user-select": "all"
      }}>{code()}</code></>}
    <p>На новом устройстве введите код до первой игры онлайн.</p>
    <input aria-label="Код привязки" autocomplete="off" placeholder="Одноразовый код" value={input()} onInput={event => edit(event.target.value)} maxlength={20} />
    <button class="key mint" disabled={busy() || input().length !== 20} onClick={() => submit("redeem")}>Подключить</button>
    <strong>Статистика тренировок</strong>
    <p>Версия с большим числом раздач заменит меньшую. Карты и повторы останутся на устройстве.</p>
    <button class="key" disabled={busy()} onClick={() => transfer("save")}>Сохранить в аккаунт</button>
    <button class="key" disabled={busy()} onClick={() => transfer("read")}>Загрузить из аккаунта</button>
    <p role="status">{status()}</p>
  </Disclosure>;
}
