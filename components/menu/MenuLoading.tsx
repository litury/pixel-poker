import { Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
export function MenuLoading(_props: {
  label: string;
}) {
  const text = useText();
  return <main class="lab league">
    <section class="frame menu-loading" aria-busy="true">
      <a href="/" class="small-link"><Icon name="back" />{text.t("Лобби")}</a>
      <span role="status">{_props.label}</span>
      <div aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
  </main>;
}
