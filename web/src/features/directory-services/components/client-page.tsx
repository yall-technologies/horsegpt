import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { smsHref, telHref } from "@/lib/directory-core";
import { isId } from "../data/form";
import { bizTerms } from "../data/terms";
import { clientsOf, visitsOf } from "../data/work";
import { dayText } from "../domain/words";
import { ClientForm } from "./client-form";
import { Fold, Part, Quiet } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";
import { VisitCard } from "./visit-card";
import { VisitForm } from "./visit-form";

const TAP = buttonClass("secondary", "sm");
/** One client: how to reach them, how to get in, and every visit, with a new one ready to write up. */
export async function ClientPage({ params, searchParams }: { params: Promise<{ id: string; client: string }>; searchParams: Promise<{ kind?: string }> }) {
  const [{ id, client }, q] = await Promise.all([params, searchParams]), b = await needBusiness(id);
  if (!isId(client)) notFound();
  const [list, visits, terms] = await Promise.all([clientsOf(b.id, client), visitsOf(b.id, client), bizTerms()]);
  const c = list.rows[0];
  if (!c) notFound();
  const at = `/directory/pro/${b.id}/clients`, kinds = terms.of("workbook", b.service_kind), kind = kinds.find((k) => k.key === q.kind) ?? kinds[0];
  const call = c.phone && telHref(c.phone), text = c.phone && smsHref(c.phone);
  return (
    <ProFrame b={b} tab="clients">
      <Part id="client" title={c.name} sub={[c.place, c.every_weeks && `every ${c.every_weeks} weeks`, c.next_on && `next ${dayText(c.next_on)}`].filter(Boolean).join(" · ")} action={<Link href={at} className="inline-flex min-h-12 items-center font-semibold">All clients</Link>}>
        <div className="flex flex-wrap gap-2">{call && <a href={call} className={TAP}>Call</a>}{text && <a href={text} className={TAP}>Text</a>}{c.handle && <ButtonLink href={`/members/${c.handle}`} size="sm" icon="envelope">Message</ButtonLink>}{c.place && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.place)}`} target="_blank" rel="noopener noreferrer" className={TAP}>Directions</a>}<ButtonLink href="/barn/billing" size="sm">Send a bill</ButtonLink></div>
        {c.gate_note && <p className="notice long-text"><strong>Getting in:</strong> {c.gate_note}</p>}
        {c.note && <p className="whitespace-pre-wrap long-text">{c.note}</p>}
        <Fold title="Change their details"><ClientForm page={b.id} c={c} /></Fold>
      </Part>
      {kind && (
        <Part id="new" title="Write up a visit">
          {kinds.length > 1 && <nav aria-label="Kind of visit" className="flex flex-wrap gap-2">{kinds.map((k) => <Link key={k.key} href={`${at}/${c.id}?kind=${k.key}#new`} aria-current={k.key === kind.key ? "true" : undefined} className={buttonClass(k.key === kind.key ? "primary" : "secondary", "sm")}>{k.label}</Link>)}</nav>}
          <VisitForm key={kind.key} page={b.id} client={c} kind={kind} />
        </Part>
      )}
      <Part id="visits" title="Visits">
        {visits.rows.length === 0 ? <Quiet>No visits written up yet.</Quiet> : <ul className="grid gap-3">{visits.rows.map((v) => { const k = terms.of("workbook").find((x) => x.key === v.kind); return <VisitCard key={v.id} v={v} links={visits.links} terms={terms} business>{k && !v.kept_at && <Fold title="Change this visit"><VisitForm page={b.id} client={c} kind={k} v={v} /></Fold>}</VisitCard>; })}</ul>}
      </Part>
    </ProFrame>
  );
}
