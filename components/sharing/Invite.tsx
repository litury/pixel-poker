import {publicOrigin} from "@/lib/platform";
import { createSignal } from "solid-js";
import { Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
import { invitation, shareVKRoomAsync } from "@/components/platform/host";
import { count } from "@/lib/analytics";
import { copyLinkAsync, shareLinkAsync } from "./share";

export function Invite(_props:{code:string;seat?:boolean}) {
  const text=useText();
  const [status,notify]=createSignal("");
  async function inviteAsync(){
    count("invite_start");
    const code=_props.code;
    const url=invitation(code,publicOrigin());
    if(await shareVKRoomAsync(url)) return;
    if(url.startsWith("https://") && await shareLinkAsync(url,code.startsWith("quick_") ? "Pixel Poker" : "Pixel Poker · "+code)) return;
    try {
      await copyLinkAsync(url);
      notify(text.en?"Copied":_props.seat?"Скопировано":url===code?"Код скопирован":"Ссылка скопирована");
    } catch { notify(code); }
  }
  return <button class={_props.seat?"seat-tag invite-seat":"small-link"} onClick={inviteAsync}>
    <Icon name="friends"/><span aria-live="polite">{status() || (text.en?"Invite":"Пригласить")}</span>
  </button>;
}
