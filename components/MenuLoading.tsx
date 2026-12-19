import {Icon} from "@/components/arcade";
import Link from "next/link";

export function MenuLoading({label}:{label:string}){
  return <main className="lab league">
    <section className="frame menu-loading" aria-busy="true">
      <Link href="/" className="small-link"><Icon name="back"/>Лобби</Link>
      <span role="status">{label}</span>
      <div aria-hidden><i/><i/><i/><i/></div>
    </section>
  </main>;
}
