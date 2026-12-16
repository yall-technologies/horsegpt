import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ShareReport } from "@/components/health/share-report";
import { VitalsChart } from "@/components/health/vitals-chart";
import { PrintButton } from "@/components/riding/print-button";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { longDate, todayIn } from "@/lib/care-dates";
import { PRESETS, SECTIONS, allergyRows, baseline, monthsAgo } from "@/lib/care-report-plus";
import { callName, getHorse } from "@/lib/data/care";
import { loadReport, parseQuery, queryString } from "@/lib/data/care-report";
import { listShares, sharingOn, tokenFor } from "@/lib/data/care-share";
import { detailWords } from "@/lib/care-report";
import { VITALS, series, type VitalKey } from "@/lib/vitals";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Care report" };

// Printable care report for one horse: pick dates and sections, print or save as PDF, download each section as CSV,
// make an expiring share link, or start from a preset for a new vet or show office, or a sale packet.
export default async function ReportPage({ params, searchParams }: { params: Promise<{ horseId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ horseId }, sp] = await Promise.all([params, searchParams]);
  const horse = await getHorse(horseId);
  if (!horse) notFound();
  const today = todayIn(await getTz());
  const q = parseQuery(sp, today);
  const rep = await loadReport(horse, q);
  const name = callName(horse);
  const facts = [horse.name !== name ? horse.name : null, horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null, horse.registryRef ? `registry ${horse.registryRef}` : null].filter(Boolean).join(" · ");
  const preset = PRESETS.find((p) => p.key === q.preset)!;
  const qs = queryString(q);
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? ""}`;
  const live = (await listShares()).flatMap((s) => { const t = tokenFor(s.path, s.expiresAt); return t ? [{ path: s.path, expires: longDate(new Date(s.expiresAt * 1000).toISOString().slice(0, 10)), url: `${base}/api/care-share/${encodeURIComponent(t)}` }] : []; });
  const usual = q.sections.includes("vitals") ? baseline(rep.input.readings, q.from ?? monthsAgo(today, 12)) : [];
  const allergies = allergyRows(rep.input.rows);
  const title = q.preset === "vet" ? "vet-visit summary" : q.preset === "sale" ? "sale packet" : "care report";
  return (
    <div className="print-sheet mx-auto grid max-w-4xl gap-4">
      <style>{`@media print { @page { margin: 14mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } tr, li { break-inside: avoid } section { break-inside: auto } }`}</style>
      <div className="no-print flex flex-wrap items-center gap-3">
        <PrintButton />
        <ButtonLink href={`/care/${horse.id}/report/csv?${qs}`} prefetch={false} icon="doc">Download CSV</ButtonLink>
        <Link href={`/care/${horse.id}`}>Back to {name}&apos;s page</Link>
        <Link href="/care/monthly">Monthly treatments, all horses</Link>
      </div>

      <form method="get" className="no-print grid gap-4 rounded-[16px] border border-line bg-card p-4" aria-label="Choose what goes in the report">
        <div><p className="mb-1 font-semibold">Start from</p>
          <ul className="flex flex-wrap gap-2">{PRESETS.map((p) => (
            <li key={p.key}><Link href={`/care/${horse.id}/report${p.key === "all" ? "" : `?preset=${p.key}`}`} aria-current={p.key === q.preset ? "page" : undefined}
              className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${p.key === q.preset ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{p.label}</Link></li>))}</ul>
          <p className="hint mt-1">{preset.help}</p>
          <input type="hidden" name="preset" value={q.preset} /></div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="field"><label htmlFor="rep-from">From</label><input id="rep-from" name="from" type="date" className="input min-h-12" defaultValue={q.from ?? ""} max={today} /></div>
          <div className="field"><label htmlFor="rep-to">To</label><input id="rep-to" name="to" type="date" className="input min-h-12" defaultValue={q.to ?? ""} max={today} /></div>
        </div>
        <fieldset className="min-w-0"><legend className="mb-1 font-semibold">Sections</legend>
          <ul className="grid gap-2 sm:grid-cols-2">{SECTIONS.map((s) => (
            <li key={s.key}><label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" name="s" value={s.key} defaultChecked={q.sections.includes(s.key)} className="h-6 w-6 accent-[#0B6E66]" /><span className="font-medium">{s.label}</span></label></li>))}</ul></fieldset>
        <div><button className="btn btn-primary min-h-12 rounded-[12px] border-[1.5px] px-5 font-semibold" type="submit">Show report</button></div>
      </form>

      <header>
        <h1 className="long-text">{name}: {title}</h1>
        {facts && <p className="text-muted">{facts}</p>}
        <p className="text-muted">{q.from || q.to ? `${q.from ? longDate(q.from) : "The start"} to ${q.to ? longDate(q.to) : longDate(today)}` : "All records"} · printed {longDate(today)}</p>
      </header>

      {rep.missing ? <NotSwitchedOn what="Reports" />
        : rep.failed ? <ErrorState title="The report didn't load." body="Reload the page to try again." /> : (
          <>
            {q.preset === "vet" && (
              <section aria-labelledby="vs" className="grid gap-3 rounded-[16px] border border-line p-4">
                <h2 id="vs" className="text-[20px]">At a glance</h2>
                <div><h3 className="text-[17px]">Allergies and reactions</h3>{allergies.length === 0 ? <p className="text-muted">None on file.</p> : <ul className="list-disc pl-5">{allergies.map((a, i) => <li key={i} className="long-text">{longDate(a.date)}: {a.title || a.kind}{detailWords(a.details) ? ` (${detailWords(a.details)})` : ""}</li>)}</ul>}</div>
                <div><h3 className="text-[17px]">{name}&apos;s usual vitals</h3>
                  {usual.length === 0 ? <p className="text-muted">Not enough readings yet. Three or more of a vital are needed to show a usual number.</p> : (
                    <ul className="list-disc pl-5">{usual.map((u) => <li key={u.key}>{u.label}: {u.usual} {u.unit} ({u.words})</li>)}</ul>)}
                  <p className="text-[14.5px] text-muted">The middle of {name}&apos;s own readings in these dates, so a vet can tell what is normal for this horse.</p></div>
              </section>
            )}
            {rep.tables.map((t) => (
              <section key={t.key} aria-labelledby={`sec-${t.key}`} className="grid gap-2">
                <div className="flex flex-wrap items-baseline gap-3"><h2 id={`sec-${t.key}`} className="flex-1 text-[20px]">{t.label}</h2>
                  <a className="no-print inline-flex min-h-12 items-center font-semibold" href={`/care/${horse.id}/report/csv?${queryString(q, { section: t.key })}`} download>Download this section (CSV)</a></div>
                {t.key === "vitals" && (["temp", "pulse", "resp", "weight"] as VitalKey[]).map((k) => { const pts = series(rep.input.readings, k); return pts.length > 1 ? <VitalsChart key={k} points={pts} vkey={k} title={VITALS[k].label} /> : null; })}
                {t.rows.length === 0 ? <p className="text-muted">Nothing on file{q.from || q.to ? " in these dates" : ""}.</p> : (
                  <table className="w-full border-collapse text-[15px]">
                    <thead><tr className="border-b border-ink text-left">{t.columns.map((c) => <th key={c} scope="col" className="py-1.5 pr-3">{c}</th>)}</tr></thead>
                    <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-line align-top">{t.columns.map((_, j) => <td key={j} className={`long-text py-1.5 pr-3 ${j === 0 ? "num whitespace-nowrap" : ""}`}>{r[j] ?? ""}</td>)}</tr>)}</tbody>
                  </table>)}
              </section>
            ))}
            {rep.tables.length === 0 && <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Pick at least one section.</p>}
            {rep.tables.every((t) => t.rows.length === 0) && rep.tables.length > 0 && <p className="text-muted">No records for {name} {q.from || q.to ? "in these dates" : "yet"}. Add records on {name}&apos;s page and they appear here.</p>}
          </>
        )}

      <Card className="no-print"><h2 className="mb-2 text-[19px]">Share this report</h2><ShareReport horseId={horse.id} query={qs} live={live} on={sharingOn()} /></Card>
      <p className="text-[14px] text-muted">Made with HorseGPT. This report lists what was entered. It is not a veterinary document.</p>
    </div>
  );
}
