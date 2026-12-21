import { Show } from "solid-js";
import { MenuDock, useLocationHash } from "@/components/menu";
import { DuelReview } from "@/components/sharing";
import { parseReview } from "@/lib/room/review";
export default function ReviewPage() {
  const model = {
    get review() {
      return review();
    }
  };
  const hash = useLocationHash();
  const review = () => parseReview(hash());
  return <main class="lab league"><section class="frame">
    <a href="/" class="desktop-return">Лобби</a><h1>Разбор раздачи</h1>
    {model.review ? <Show keyed when={String(hash())}>{_key => <DuelReview review={model.review!} />}</Show> : <p>Проверьте ссылку на разбор.</p>}
  </section><MenuDock /></main>;
}
