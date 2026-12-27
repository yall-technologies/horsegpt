import type { Metadata } from "next";
import Link from "next/link";
import { Day, Due } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { dollars } from "@core/forms/show";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { STAGE } from "../config/limits";
import { loadOffice, type Office } from "../services/load-office";
import type { Agreement, Horse } from "../services/rows";
import { CARD, Head, NotLoaded, PAGE, Switched } from "./bits";

export const officeMetadata: Metadata = { title: "Rescue horses" };
const nameOf = (h: Horse) => h.horse_name || h.title;
const Open = ({ h }: { h: Horse }) => <Link href={`/rescue/office/${h.id}`} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{nameOf(h)}</Link>;

const Row = ({ h, o, how }: { h: Horse; o: Office; how?: string }) => (
  <li className={CARD}>
    <Open h={h} />
    <p className="text-[15px] text-muted long-text"><Facts parts={[how, h.intake_on && <><span>Came in</span> <Day on={h.intake_on} today={o.today} /></>, h.adopted_on && <><span>Went home</span> <Day on={h.adopted_on} today={o.today} /></>, h.foster_id && o.fosterOf.get(h.foster_id), h.fee_cents !== null && dollars(h.fee_cents)]} /></p>
  </li>
);
const Papers = ({ list }: { list: Agreement[] }) => <ul className="grid gap-3">{list.map((a) => <li key={a.id} className={CARD}><Link href={`/rescue/office/agreements/${a.id}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{a.horse_name}</Link></li>)}</ul>;

async function Body() {
  const o = await loadOffice();
  if (!o) return null;
  const stages = Object.entries(STAGE).map(([key, label]) => ({ key, label, rows: o.here.filter((h) => h.stage === key) })).filter((s) => s.rows.length > 0);
  return (
    <div className={PAGE}>
      <Head title="Rescue horses" sub="Every horse you've taken in, from the day it came to the day it goes home." tab="office" action={<ButtonLink href="/rescue/office/new" variant="primary" icon="plus">Take in a horse</ButtonLink>} />
      {o.failed && <NotLoaded />}
      {o.toAnswer.length > 0 && <section className="grid gap-3" aria-labelledby="answer"><h2 id="answer">Adoption agreements waiting for your answer</h2><Papers list={o.toAnswer} /></section>}
      {o.soon.length > 0 && <section className="grid gap-3" aria-labelledby="soon"><h2 id="soon">Check-ins coming up</h2>
        <ul className="grid gap-3">{o.soon.map((h) => <li key={h.id} className={CARD}><Open h={h} />{h.next_check_on && <p className="font-semibold"><Due on={h.next_check_on} today={o.today} /></p>}</li>)}</ul></section>}
      {o.here.length === 0 && !o.failed && <EmptyState icon="horse" title="No horses here now" body="When a horse comes in, write it down here. Only a name is needed." action={{ label: "Take in a horse", href: "/rescue/office/new" }} />}
      {stages.map((s) => <section key={s.key} className="grid gap-3" aria-labelledby={`stage-${s.key}`}><h2 id={`stage-${s.key}`}>{s.label}</h2><ul className="grid gap-3">{s.rows.map((h) => <Row key={h.id} h={h} o={o} />)}</ul></section>)}
      {o.settled.length > 0 && <MoreBox title="Horses that are settled" count={o.settled.length}><ul className="grid gap-3">{o.settled.map((h) => <Row key={h.id} h={h} o={o} how={STAGE[h.stage as keyof typeof STAGE]} />)}</ul></MoreBox>}
      {o.signed.length > 0 && <MoreBox title="Agreements you said yes to" count={o.signed.length}><Papers list={o.signed} /></MoreBox>}
    </div>
  );
}
export const OfficePage = () => <Switched>{Body}</Switched>;
