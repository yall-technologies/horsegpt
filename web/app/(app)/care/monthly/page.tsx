import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/riding/print-button";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { monthlyOverview, type OverviewRecord } from "@/lib/care-report-plus";
import { callName, listCareRecords, listHorses } from "@/lib/data/care";
import { addMonths } from "@/lib/money-plus";
import { dollars } from "@/lib/expense-csv";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Monthly treatments" };

// One month, every horse: the health, vaccine, farrier and dental work done and what it cost. Handy for billing owners.
export default async function Monthly({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const today = todayIn(await getTz());
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const [recs, horses] = await Promise.all([listCareRecords({ areas: ["health", "vaccines", "farrier", "dental"], limit: 2000 }), listHorses()]);
  if (recs.failed || horses.failed) return <ErrorState title="Treatments didn't load." body="Reload the page to try again." />;
  const records: OverviewRecord[] = recs.rows.map((r) => ({ animalId: r.animalId, date: r.date, area: r.area, kind: r.kind, title: r.title, cost: r.cost }));
  const out = monthlyOverview(records, ym, horses.rows.map((h) => ({ id: h.id, name: callName(h) })));
  const total = out.reduce((n, h) => n + h.cost, 0);
  return (
    <div className="print-sheet grid gap-4">
      <style>{`@media print { @page { margin: 14mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } tr, li { break-inside: avoid } }`}</style>
      <div className="no-print"><PageHeader title="Monthly treatments" sub="Every horse, one month: vet, vaccine, farrier and dental work, with costs." /></div>
      <nav aria-label="Month" className="no-print flex flex-wrap items-center gap-3">
        <Link href={`/care/monthly?month=${addMonths(ym, -1)}`} className="inline-flex min-h-12 items-center font-semibold">Earlier month</Link>
        <strong>{monthTitle(`${ym}-01`)}</strong>
        {ym < today.slice(0, 7) && <Link href={`/care/monthly?month=${addMonths(ym, 1)}`} className="inline-flex min-h-12 items-center font-semibold">Later month</Link>}
        <PrintButton /><ButtonLink href={`/care/monthly/csv?month=${ym}`} prefetch={false} icon="doc">Download CSV</ButtonLink>
      </nav>
      <h1 className="hidden print:block">Monthly treatments: {monthTitle(`${ym}-01`)}</h1>
      {out.length === 0 ? <EmptyState icon="database" title="Nothing recorded this month" body="Vet visits, shots, farrier and dental records you add show up here by month." /> : (
        <>
          {out.map((h) => (
            <section key={h.id} aria-labelledby={`h-${h.id}`} className="rounded-[16px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-baseline gap-3"><h2 id={`h-${h.id}`} className="long-text flex-1 text-[20px]">{h.name}</h2><span className="num font-semibold">{h.cost ? dollars(h.cost) : "No cost entered"}</span></div>
              <ul className="mt-2 grid gap-1">{h.rows.map((r, i) => <li key={i} className="long-text flex flex-wrap gap-x-3"><span className="num text-muted">{longDate(r.date)}</span><span className="flex-1">{r.title || r.kind}</span>{r.cost != null && <span className="num">{dollars(Math.round(r.cost * 100))}</span>}</li>)}</ul>
            </section>
          ))}
          <p className="num text-[18px] font-semibold">Total for {monthTitle(`${ym}-01`)}: {dollars(total)}</p>
        </>
      )}
    </div>
  );
}
