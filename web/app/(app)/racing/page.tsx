import type { Metadata } from "next";
import Link from "next/link";
import { countedProgeny, type CountedProgeny } from "@/lib/data/progeny";
import { findResults, findSales, resultsFor, placeLabel, type FindHit, type ResultLine, type Sale } from "@/lib/data/results-read";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";
import { ResultsTabs } from "@/components/results/results-tabs";
import { MoneyCell } from "@/components/results/money-cell";
import { ProgenyList } from "@/components/results/progeny-list";
import { day, eventHref, historyHref, timeOrScore } from "@/components/results/format";

export const metadata: Metadata = { title: "Race records and sales" };

// Research a sale horse, sire or race record: a horse's race results and public sale results, and a sire's offspring.
export default async function RacingPage({ searchParams }: { searchParams: Promise<{ q?: string; sire?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const sire = (sp.sire ?? "").trim().slice(0, 120);
  const [hits, sales, progeny] = await Promise.all([
    q.length >= 2 ? findResults(q) : null,
    q.length >= 3 ? findSales(q) : null,
    sire.length >= 3 ? countedProgeny(sire) : null,
  ]);
  const horses = hits?.ok ? hits.data.filter((h) => h.kind === "horse" && h.src === "equine") : [];
  const top = horses[0];
  const races = top ? await resultsFor("horse", "equine", top.ref, 100) : null;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Results" sub="Race records, public sale results and sire offspring, each with its source." />
      <ResultsTabs current="racing" />

      <section aria-labelledby="h-horse" className="grid gap-3">
        <h2 id="h-horse">Look up a horse</h2>
        <form method="get" role="search" aria-label="Horse or sale search" className="flex flex-wrap items-end gap-2">
          {sire && <input type="hidden" name="sire" value={sire} />}
          <Field label="Horse name, or a sire or dam for sale results" htmlFor="rc-q" className="min-w-0 flex-1">
            <TextInput id="rc-q" name="q" type="search" defaultValue={q} placeholder="For example: Sample Sire Bold" autoComplete="off" />
          </Field>
          <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Search</button>
        </form>
        {q.length >= 2 && <HorseAnswer q={q} hits={hits} horses={horses} top={top} races={races} />}
        {q.length >= 3 && <SalesAnswer q={q} sales={sales} />}
      </section>

      <section aria-labelledby="h-sire" className="grid gap-3">
        <h2 id="h-sire">Sire offspring with published results</h2>
        <form method="get" role="search" aria-label="Sire search" className="flex flex-wrap items-end gap-2">
          {q && <input type="hidden" name="q" value={q} />}
          <Field label="Sire's registered name" htmlFor="rc-sire" className="min-w-0 flex-1">
            <TextInput id="rc-sire" name="sire" type="search" defaultValue={sire} placeholder="For example: Sample Rusty Drifter" autoComplete="off" />
          </Field>
          <button type="submit" className={buttonClass("secondary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Find offspring</button>
        </form>
        {sire.length >= 3 && <ProgenyAnswer sire={sire} progeny={progeny} />}
      </section>
    </div>
  );
}

type L<T> = { ok: true; data: T } | { ok: false; error: string; offline: boolean } | null;

function HorseAnswer({ q, hits, horses, top, races }: { q: string; hits: L<FindHit[]>; horses: FindHit[]; top?: FindHit; races: L<ResultLine[]> }) {
  if (hits && !hits.ok) return <ErrorState title="Race records can't be searched right now" body={hits.error} />;
  if (!top) return <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No race or show records for a horse named “{q}”. Sale results, if any, are below.</p>;
  return (
    <div className="grid gap-2">
      <h3 className="text-[18px]">Race and show records for <Link href={historyHref("horse", "equine", top.ref, top.name)} className="underline">{top.name}</Link></h3>
      {top.detail && <p className="text-[14.5px] text-muted">{top.detail}</p>}
      {races && !races.ok ? <ErrorState title="These results didn't load" body={races.error} />
        : !races?.data.length ? <p className="text-[15.5px]">No published results for this horse yet.</p>
        : (
          <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {races.data.slice(0, 25).map((l, i) => (
              <li key={i} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 md:px-5">
                <p className="w-14 text-[20px] font-bold num">{placeLabel(l.place)}</p>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold long-text">{l.event_src && l.event_ref ? <Link href={eventHref(l.event_src, l.event_ref)} className="underline">{l.event_name ?? "Event"}</Link> : l.event_name}</p>
                  <p className="text-[14.5px] text-muted">{[day(l.event_date), l.class_name, l.discipline, timeOrScore(l.time_sec, l.score)].filter(Boolean).join(" · ")}</p>
                  <p className="text-[14px] text-muted">Source: {l.source_url ? <a href={l.source_url} target="_blank" rel="noopener noreferrer" className="underline">{l.source_label ?? "Published results"}<span className="sr-only"> (opens a new tab)</span></a> : l.source_label}</p>
                </div>
                <MoneyCell money={l.money} source={l.source_label} />
              </li>
            ))}
          </ol>
        )}
      {horses.length > 1 && (
        <p className="text-[15px]">Other horses with this name: {horses.slice(1, 6).map((h, i) => <span key={h.ref}>{i ? ", " : ""}<Link href={historyHref("horse", "equine", h.ref, h.name)} className="underline">{h.name}{h.detail ? ` (${h.detail})` : ""}</Link></span>)}</p>
      )}
    </div>
  );
}

function SalesAnswer({ q, sales }: { q: string; sales: L<Sale[]> }) {
  if (sales && !sales.ok) return <ErrorState title="Sale results can't be searched right now" body={sales.error} />;
  const rows = sales?.ok ? sales.data : [];
  return (
    <div className="grid gap-2">
      <h3 className="text-[18px]">Public sale results</h3>
      {!rows.length ? <p className="text-[15.5px]">No public sale results for “{q}” (horse name, or exact sire or dam name).</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.map((s, i) => (
            <li key={i} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 md:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold long-text">{s.horse ?? "Horse not named"}{s.hip ? <span className="font-normal text-muted"> · Hip {s.hip}</span> : null}</p>
                <p className="text-[14.5px] text-muted">{[s.sire ? `By ${s.sire}` : null, s.dam ? `out of ${s.dam}` : null, s.sex].filter(Boolean).join(" · ")}</p>
                <p className="text-[14.5px]">{[s.sale_name, s.sale_date ? day(s.sale_date) : null].filter(Boolean).join(" · ")}</p>
                <p className="text-[14px] text-muted">Source: {s.source_url ? <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="underline">{s.source_label}<span className="sr-only"> (opens a new tab)</span></a> : s.source_label}</p>
              </div>
              <div className="text-right">
                <p className="font-bold num">{s.price ?? "Price not listed"}</p>
                {s.status && <p className="text-[14px] text-muted">{s.status === "sold" ? "Sold" : s.status.replace(/_/g, " ")}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProgenyAnswer({ sire, progeny }: { sire: string; progeny: L<CountedProgeny[]> }) {
  if (progeny && !progeny.ok) return <ErrorState title="Offspring can't be read right now" body={progeny.error} />;
  const rows = progeny?.ok ? progeny.data : [];
  if (!rows.length) return <EmptyState icon="horse" title={`No offspring of “${sire}” with published results`} body="Use the sire's full registered name, spelled as on papers." />;
  const money = rows.reduce((t, r) => t + (r.money ?? 0), 0);
  return <ProgenyList rows={rows} money={money} sire={sire} />;
}
