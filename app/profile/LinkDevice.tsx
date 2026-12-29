import { createSignal, For, onCleanup, Show } from "solid-js";
import { watch } from "@/client/reactivity";
import { Disclosure } from "@/components/arcade";
import { useText } from "@/components/locale";
import { loginProof } from "@/components/platform/host";
import { playerToken } from "@/lib/room/identity";
import { gamePlatform } from "@/lib/platform";
import { syncTrainingAsync } from "@/client/trainingSync";
import { postAsync, ApiError } from "@/client/api";
import { copyLinkAsync } from "@/components/sharing/share";
import { publishPortrait } from "@/components/platform/sdkPortrait";

type Device = { id:string; provider:string; current:boolean };
type Account = {
  pixelId:string;
  alias:string;
  shared:boolean;
  canShare:boolean;
  deleting:boolean;
  logins:Device[];
  sessions?: (Device & {expires:string})[];
  pending?:{ id:string|null; provider:string; expires:string };
  waiting:boolean;
};

export function LinkDevice() {
  const text=useText();
  const label=(_ru:string,_en:string)=>text.en?_en:_ru;
  const initial=location.hash.match(/^#pair=([a-f0-9]{20})$/)?.[1]??"";
  const origin=gamePlatform()==="web"?location.origin:import.meta.env.VITE_PAIRING_ORIGIN;
  if(initial) history.replaceState(history.state,"",location.pathname+location.search);
  const [open,toggle]=createSignal(!!initial);
  const [input,edit]=createSignal(initial);
  const [account,update]=createSignal<Account>();
  const [code,show]=createSignal("");
  const [image,render]=createSignal("");
  const [status,notify]=createSignal("");
  const [busy,wait]=createSignal(false);
  const [removing,select]=createSignal("");
  const [confirming,confirmAction]=createSignal<"publish"|"erase"|"reroll">();
  const current=()=>account()?.logins.find(device=>device.current);
  const pending=()=>account()?.pending;
  const approval=()=>{
    const request=pending();
    return request?.id ? {id:request.id,provider:request.provider} : undefined;
  };
  const short=(_id:string)=>_id.slice(0,8).toUpperCase();
  const platform=(_name:string)=>_name==="telegram"?"Telegram":_name==="vk"?"VK":label("Устройство","Device");
  let version=0;
  onCleanup(()=>version++);

  async function copyAsync(_value:string){
    try {
      await copyLinkAsync(_value);
      notify(label("Скопировано","Copied"));
    } catch { notify(label("Выделите и скопируйте код","Select and copy the code")); }
  }
  async function requestAsync(_action:string,_id?:string) {
    const login=loginProof(playerToken());
    if(!login.proof) throw new Error();
    const permission=_action==="publish"?{version:"1",consent:true}:{};
    const response=await postAsync("/api/account/link",{...login,action:_action,id:_id,...permission,code:_action==="redeem"?input():undefined},AbortSignal.timeout(10000));
    if(!response.ok) throw new ApiError(response.status);
    return response;
  }
  async function loadAsync() {
    const revision=++version;
    try {
      const next:Account=await (await requestAsync("list")).json();
      if(version!==revision) return;
      if(account()?.pixelId!==next.pixelId) confirmAction(undefined);
      publishPortrait(next.pixelId,gamePlatform(),next.alias);
      if(account()?.pixelId && account()?.pixelId!==next.pixelId){
        notify(label("Аккаунт подключён","Account connected"));
      } else if(account()?.waiting && !next.waiting) notify(label("Заявка закрыта","Request closed"));
      if(!next.pending) show("");
      if(account()?.pixelId!==next.pixelId) window.dispatchEvent(new Event("pixel-account-linked"));
      update(next);
    } catch {
      if(version===revision) notify(label("Нет связи. Откройте раздел снова.","Offline. Reopen this section."));
    }
  }
  async function actAsync(_action:string,_id?:string){
    if(busy()) return;
    version++;
    wait(true);
    notify("");
    try {
      if(_action==="sync"){
        const result=await syncTrainingAsync(true);
        notify(result==="local"?label("Пока только на устройстве","Local progress only"):
          result==="conflict"?label("Есть две истории. Локальные данные сохранены.","Two histories found. Local data kept."):
          label("Данные сверены","Progress checked"));
        return;
      }
      const response=await requestAsync(_action,_id);
      confirmAction(undefined);
      if(_action==="reroll") notify(label("Персонаж изменён","Character updated"));
      if(_action==="withdraw") notify(label("Профиль скрыт","Social profile hidden"));
      if(_action==="publish") notify(label("Профиль появится при входе за стол","Your profile will appear at the next table"));
      if(_action==="issue") show((await response.json()).code);
      if(_action==="redeem") edit("");
      if(_action==="approve") notify(label("Вход подтверждён","Access confirmed"));
      if(_action==="revoke") notify(label("Вход отключён","Access removed"));
      if(_action==="expire") notify(label("Сессия удалена","Session removed"));
      select("");
      await loadAsync();
    } catch(error) {
      const status=error instanceof ApiError?error.status:0;
      notify(status===409 && _action==="reroll"?label("Сначала выйдите из-за стола","Leave the table first"):
        status===409?label("Есть игровой прогресс или открытый стол. Аккаунты не объединены.","Progress or active table found. Accounts kept separate."):
        status===410?label("Код истёк или уже использован","Code expired or used"):
        status===429?label("Попробуйте чуть позже","Try again shortly"):
        label("Не удалось выполнить запрос","Request failed"));
    } finally { wait(false); }
  }
  watch(()=>[open()],()=>{
    if(!open()) return;
    function refresh(){ if(!document.hidden && !busy()) void loadAsync(); }
    refresh();
    const controller=new AbortController();
    window.addEventListener("pixel-platform-ready",refresh,{signal:controller.signal});
    document.addEventListener("visibilitychange",refresh,{signal:controller.signal});
    return ()=>controller.abort();
  });
  watch(()=>[open(),!!pending(),account()?.waiting],()=>{
    if(!open() || !(pending() || account()?.waiting)) return;
    const timer=setInterval(()=>{if(!document.hidden && !busy()) void loadAsync();},3000);
    return ()=>clearInterval(timer);
  });
  watch(()=>[code()],()=>{
    render("");
    const value=code();
    let active=true;
    if(value && origin) void import("uqr").then(({renderSVG})=>{
      if(active) render("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(renderSVG(origin+"/profile#pair="+value)));
    }).catch(()=>{});
    return ()=>{active=false;};
  });
  return <Disclosure label={label("Мой аккаунт","My account")} icon="lock" open={open()} onToggle={()=>toggle(!open())}>
    <div class="account-links">
      <Show when={account()}>{info=><>
        <button class="key account-id" onClick={()=>copyAsync(info().pixelId)}>Pixel ID · {short(info().pixelId)} · {label("Копировать","Copy")}</button>
        <Show when={!info().deleting} fallback={<p>{label("Заявка на удаление принята. Выйдите со всех столов. Аккаунт будет удалён при обслуживании сервера.","Deletion requested. Leave all tables. Your account will be deleted during server maintenance.")}</p>}>
        <Show when={!confirming()}>
          <button class="key" disabled={busy()} onClick={()=>confirmAction("reroll")}>{label("Сменить персонажа","Change character")} · {info().alias}</button>
          <Show when={info().shared} fallback={info().canShare && <button class="key" onClick={()=>confirmAction("publish")}>{label("Показать имя и фото","Show name and photo")}</button>}>
            <button class="key" disabled={busy()} onClick={()=>actAsync("withdraw",info().pixelId)}>{label("Отозвать согласие","Withdraw consent")}</button>
          </Show>
        </Show>
        <Show when={confirming()}>{action=><>
          <p>{action()==="publish"
            ? label("Разрешаю показывать имя, фамилию и фото из текущей соцсети всем игрокам на всех платформах за столом, в рейтингах и списках игроков до отзыва здесь. Для игры это не обязательно.","I allow my name and photo to appear to all players across platforms at tables, in rankings and player lists until withdrawn here. Optional.")
            : action()==="erase"
              ? label("Удалить аккаунт на всех связанных устройствах? Прогресс, друзья и рейтинг будут потеряны. Локальные повторы останутся на устройствах.","Delete this account across all linked devices? Progress, friends and rating will be lost. Local replays stay on devices.")
              : label("Вы получите новое имя и образ. Рейтинг и друзья сохранятся. Показ соцпрофиля отключится.","Get a new name and look. Keep your rating and friends. Social sharing will turn off.")}</p>
          <button class="key" disabled={busy()} onClick={()=>actAsync(action(),info().pixelId)}>{action()==="publish"?label("Даю согласие","I consent"):action()==="erase"?label("Запросить удаление","Request deletion"):label("Сменить бесплатно","Change for free")}</button>
          <button class="key" disabled={busy()} onClick={()=>confirmAction(undefined)}>{label("Отмена","Cancel")}</button>
        </>}</Show>
        <For each={info().logins}>{device=><div class="account-row">
          <span>{platform(device.provider)} · {short(device.id)}</span>
          {device.current?<strong>{label("Вы","You")}</strong>:
            <button disabled={busy()} class="key" onClick={()=>select(removing()===device.id?"":device.id)}>{label("Отключить","Remove")}</button>}
        </div>}</For>
        <Show when={info().sessions?.length}>
          <Disclosure label={label("Сохранённые сессии","Saved sessions")} icon="lock">
            <p>{label("Завершение сессии не отключает вход через платформу.","Removing a session does not disable platform login.")}</p>
            <For each={info().sessions}>{session=><div class="account-row">
              <span>{platform(session.provider)} · {label("до","until")} {new Date(session.expires).toLocaleString(text.en?"en":"ru",{dateStyle:"short",timeStyle:"short"})}</span>
              {session.current ? <strong>{label("Вы","You")}</strong> :
                <button class="small-link" disabled={busy()} onClick={()=>actAsync("expire",session.id)}>{label("Завершить","End")}</button>}
            </div>}</For>
          </Disclosure>
        </Show>
        <Show when={removing()}><button class="key red" disabled={busy()} onClick={()=>actAsync("revoke",removing())}>
          {label("Отключить вход","Remove login")} {short(removing())}?
        </button></Show>
        <Show when={!info().waiting && !pending()}>
          <button class="key gold" disabled={busy()} onClick={()=>actAsync("issue")}>{label("Получить код","Get code")}</button>
          <p>{label("Подключает к другому аккаунту. Его настройки заменят местные. Прогресс не складывается.","Join another account and use its settings. Progress is not combined.")}</p>
          <div class="account-row">
            <input aria-label={label("Код привязки","Pairing code")} placeholder={label("Код с другого устройства","Code from other device")}
              autocomplete="off" value={input()} onInput={event=>edit(event.currentTarget.value.toLowerCase().replace(/\s/g,""))} />
            <button class="key mint" disabled={busy() || !/^[a-f0-9]{20}$/.test(input())} onClick={()=>actAsync("redeem")}>{label("Войти","Link")}</button>
          </div>
        </Show>
        <Show when={pending() && !pending()?.id}>
          <p>{label("Введите код на другом устройстве в течение 5 минут. Не отправляйте его другим людям.","Enter this code on your other device within 5 minutes. Never share it.")}</p>
          <Show when={image()}><img src={image()} width="176" height="176" alt="QR"
            onLoad={event=>event.currentTarget.scrollIntoView({block:"center"})} /></Show>
          <Show when={code()} fallback={<button class="key" onClick={()=>actAsync("issue")}>{label("Новый код","New code")}</button>}>
            <button class="key account-id" onClick={()=>copyAsync(code())}>{code()}</button>
          </Show>
        </Show>
        <Show keyed when={approval()}>{request=><>
          <p>{label("Сверьте номер на втором устройстве. Подтверждайте только свой вход.","Match this number on your other device. Only confirm your own login.")}</p>
          <strong>{platform(request.provider)} · {short(request.id)}</strong>
          <button class="key mint" disabled={busy()} onClick={()=>actAsync("approve",request.id)}>{label("Подтвердить","Approve")}</button>
        </>}</Show>
        <Show keyed when={info().waiting && current()?.id}>{id => <strong>{label("Подтвердите на первом устройстве","Approve on the first device")} · {short(id)}</strong>}</Show>
        <Show when={pending() || info().waiting}><button class="key" disabled={busy()} onClick={()=>actAsync("cancel")}>{label("Отменить","Cancel")}</button></Show>
        <p>{label("Тренировки синхронизируются после серии. Повторы остаются здесь.","Training syncs after a series. Replays stay on this device.")}</p>
        <button class="key" disabled={busy() || info().waiting} onClick={()=>actAsync("sync")}>{label("Сверить тренировки","Sync training")}</button>
        <Show when={!confirming()}><button class="small-link" disabled={busy()} onClick={()=>confirmAction("erase")}>{label("Удалить аккаунт","Delete account")}</button></Show>
        </Show>
      </>}</Show>
      <span role="status">{status()}</span>
    </div>
  </Disclosure>;
}
