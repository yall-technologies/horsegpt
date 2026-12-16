import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/riding/print-button";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { isYmd, longDate, todayIn } from "@/lib/care-dates";
import { detailWords } from "@/lib/care-report";
import { callName, getHorse } from "@/lib/data/care";
import { careReport } from "@/lib/data/health";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Care report" };

// Printable care report for one horse. The app frame hides when printing; "Print" also saves as PDF.
export default async function ReportPage({ params, searchParams }: { params: Promise<{ horseId: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const [{ horseId }, sp] = await Promise.all([params, searchParams]);
  const horse = await getHorse(horseId);
  if (!horse) notFound();
  const from = isYmd(sp.from) ? sp.from : null, to = isYmd(sp.to) ? sp.to : null;
  const today = todayIn(await getTz());
  const rep = await careReport(horse.id, from, to);
  const name = callName(horse);
  const facts = [horse.name !== name ? horse.name : null, horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean).join(" · ");
  return (
    <div className="print-sheet mx-auto grid max-w-4xl gap-4">
      <style>{`@media print { @page { margin: 14mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } tr, li { break-inside: avoid } }`}</style>
      <div className="no-print flex flex-wrap items-center gap-3">
        <PrintButton />
        <ButtonLink href={`/care/${horse.id}/report/csv${from || to ? `?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}` : ""}`} prefetch={false} icon="doc">Download CSV</ButtonLink>
        <Link href={`/care/${horse.id}`}>Back to {name}&apos;s page</Link>
      </div>
      <form method="get" className="no-print flex flex-wrap items-end gap-3" aria-label="Choose dates">
        <div className="field"><label htmlFor="rep-from">From</label><input id="rep-from" name="from" type="date" className="input min-h-12" defaultValue={from ?? ""} max={today} /></div>
        <div className="field"><label htmlFor="rep-to">To</label><input id="rep-to" name="to" type="date" className="input min-h-12" defaultValue={to ?? ""} max={today} /></div>
        <button className="btn btn-secondary min-h-12 rounded-[12px] border-[1.5px] px-5 font-semibold" type="submit">Show these dates</button>
      </form>
      <header>
        <h1 className="long-text">{name}: care report</h1>
        {facts && <p className="text-muted">{facts}</p>}
        <p className="text-muted">{from || to ? `${from ? longDate(from) : "The start"} to ${to ? longDate(to) : longDate(today)}` : "All records"} · printed {longDate(today)}</p>
      </header>
      {rep.state === "missing" ? <NotSwitchedOn what="Reports" />
        : rep.state === "error" ? <ErrorState title="The report didn't load." body="Reload the page to try again." />
        : rep.rows.length === 0 ? <p className="rounded-[16px] border border-line bg-card p-4 text-muted">No records for {name} {from || to ? "in these dates" : "yet"}. Add records on {name}&apos;s page and they appear here.</p>
        : (
          <table className="w-full border-collapse text-[15px]">
            <caption className="mb-2 text-left font-semibold">{rep.rows.length} record{rep.rows.length === 1 ? "" : "s"}, newest first</caption>
            <thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 pr-3">Date</th><th scope="col" className="pr-3">Area</th><th scope="col" className="pr-3">What</th><th scope="col">Details</th></tr></thead>
            <tbody>
              {rep.rows.map((r, i) => (
                <tr key={i} className="border-b border-line align-top">
                  <td className="num whitespace-nowrap py-1.5 pr-3">{longDate(r.date)}</td>
                  <td className="pr-3">{r.area}</td>
                  <td className="long-text pr-3 font-semibold">{r.title || r.kind}{r.title && r.title !== r.kind ? <span className="block font-normal text-muted">{r.kind}</span> : null}</td>
                  <td className="long-text">
                    {[detailWords(r.details), r.provider ? `By: ${r.provider}` : "", r.nextDue ? `Next due: ${longDate(r.nextDue)}` : "", r.expires ? `Expires: ${longDate(r.expires)}` : "", r.files ? `${r.files} file${r.files === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      <p className="text-[14px] text-muted">Made with HorseGPT. This report lists what was entered. It is not a veterinary document.</p>
    </div>
  );
}
