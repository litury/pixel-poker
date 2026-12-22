import { createSignal, For, Show } from "solid-js";
import { Disclosure } from "@/components/arcade";
import { useText } from "@/components/locale";
import { requestProgressAsync } from "./useProgress";

export function Feedback(_props:{target?:string}) {
  const text=useText();
  const [busy,wait]=createSignal(false);
  const [sent,confirm]=createSignal(false);
  const [error,warn]=createSignal(false);
  const topics=()=>_props.target ? [["name","Имя","Name"],["conduct","Поведение","Conduct"]]
    : [["sound","Звук","Audio"],["display","Интерфейс","Layout"],["connection","Связь","Connection"],["coach","Тренер","Coach"]];
  async function sendAsync(_kind:string){
    if(busy() || sent()) return;
    wait(true);
    warn(false);
    try {
      await requestProgressAsync({feedback:{kind:_kind,target:_props.target}},AbortSignal.timeout(10000));
      confirm(true);
    } catch { warn(true); } finally { wait(false); }
  }
  return <Disclosure icon="info" label={_props.target ? text.en?"Report player":"Пожаловаться" : text.en?"Report a problem":"Сообщить о проблеме"}>
    <Show when={!sent()} fallback={<span role="status">{text.en?"Report received":"Обращение принято"}</span>}>
      <small>{text.en?"Select a category to submit. One report per hour.":"Нажмите на тему, чтобы отправить. Одно обращение в час."}</small>
      <div class="paired-actions"><For each={topics()}>{topic=>
        <button class="small-link" disabled={busy()} onClick={()=>sendAsync(topic[0])}>{topic[text.en?2:1]}</button>
      }</For></div>
      {error() && <small role="alert">{text.en?"Not sent. Try later.":"Не отправлено. Попробуйте позже."}</small>}
    </Show>
  </Disclosure>;
}
