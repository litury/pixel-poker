import { Icon } from "@/components/arcade";
export function MenuLoading(_props: {
  label: string;
}) {
  return <main class="lab league">
    <section class="frame menu-loading" aria-busy="true">
      <a href="/" class="small-link"><Icon name="back" />Лобби</a>
      <span role="status">{_props.label}</span>
      <div aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
  </main>;
}
