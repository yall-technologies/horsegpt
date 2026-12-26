import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { rollupSire, trustMix, type Figure } from "@/lib/community-core";
import { getSire } from "@/lib/data/community";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select } from "@/components/care/fields";
import { TrustChip, TrustLegendLink } from "@features/uploads-documents";
import { WrongButton } from "@/components/community/wrong-sheet";
import { countedProgeny } from "@/lib/data/progeny";
import { classResults } from "@/lib/run-words";
import { FollowButton } from "@features/results-standings/server";
import { ProgenyList } from "@/components/results/progeny-list";
import { ValueReport } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Sire" };

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// One sire: offspring results rolled up, with the trust mix, sources and member uploads behind each figure.
export default async function SirePage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ discipline?: string; year?: string }> }) {
  const { key: raw } = await params;
  const key = decodeURIComponent(raw);
  const sp = await searchParams;
  const r = await getSire(key);
  const sireName = r.sire?.sire_name ?? key;
  const progeny = await countedProgeny(sireName);
  const published = <PublishedResults sire={sireName} r={progeny} />;
  const report = <Suspense fallback={<p role="status" className="text-muted">Putting the report together…</p>}><ValueReport sire={sireName} progeny={progeny} /></Suspense>;
  if (r.state === "error") return <div className="mx-auto mt-4 grid max-w-[1000px] gap-5"><ErrorState title="This sire page didn't load" body="Nothing is lost. Try again in a minute." />{published}{report}</div>;
  if (!r.sire) {
    return (
      <div className="mx-auto grid max-w-[1000px] gap-5">
        <p><Link href="/sires" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Sires</Link></p>
        <PageHeader title={key.toUpperCase()} sub="Offspring results, free to look up" />
        {published}
        <EmptyState icon="horse" title={r.state === "missing" ? "Member-matched sire figures aren't switched on yet" : "No member-matched figures for this sire yet"}
          body="Sire pages fill in as results are matched to sires." action={{ label: "Find a sire", href: "/sires" }} />
        {report}
      </div>
    );
  }
  const s = r.sire;
  const discipline = sp.discipline && r.results.some((x) => x.discipline === sp.discipline) ? sp.discipline : null;
  const year = sp.year && /^\d{4}$/.test(sp.year) ? sp.year : null;
  const roll = rollupSire(r.results, { discipline, year });
  const filtered = discipline || year;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <p><Link href="/sires" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Sires</Link></p>
      <PageHeader title={s.sire_name} sub={[s.reg_no ? `Reg. ${s.reg_no}` : null, s.foal_year ? `Foaled ${s.foal_year}` : null, "Offspring results, free to look up"].filter(Boolean).join(" · ")} />

      <form method="get" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-side p-3.5 md:grid-cols-[1fr_1fr_auto] md:items-end" aria-label="Filter offspring results">
        <Field label="Discipline" htmlFor="f-d">
          <Select id="f-d" name="discipline" defaultValue={discipline ?? ""}>
            <option value="">All disciplines</option>
            {roll.disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Year" htmlFor="f-y">
          <Select id="f-y" name="year" defaultValue={year ?? ""}>
            <option value="">All years</option>
            {roll.years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        <button type="submit" className={buttonClass("secondary", "md", "col-span-2 w-full md:col-span-1 md:w-auto")}><Icon name="filter" size={20} />Show</button>
      </form>
      {filtered && <p className="-mt-2 text-[15px]">Showing {[discipline, year].filter(Boolean).join(", ")}. <Link href={`/sires/${encodeURIComponent(key)}`}>Show everything</Link></p>}

      {!roll.top.length ? (
        <EmptyState icon="ribbon" title="No counted offspring results here" body={filtered ? "Nothing matches these filters. Try all years." : "Results only count once the foal's sire is backed by papers, a registry or proof."} />
      ) : (
        <>
          <section aria-labelledby="fig-h" className="grid gap-3">
            <h2 id="fig-h" className="sr-only">Figures</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FigureCard label="Offspring with results" value={String(roll.offspring.value)} f={roll.offspring} mixLabel="Sire on record" unit="horses" />
              <FigureCard label="Earners" value={String(roll.earners.value)} f={roll.earners} mixLabel="Sire on record" unit="horses" />
              <FigureCard label="Money counted" value={usd(roll.money.value)} f={roll.money} mixLabel="Result sources" unit="results" />
              <FigureCard label="Average per earner" value={usd(roll.average)} f={roll.money} note="From the money counted" />
            </div>
            <p className="text-[15px] num">{classResults(roll.runs.value)}, {roll.placings.value} placings. Money only counts what HorseGPT holds; it&apos;s never called lifetime earnings. <TrustLegendLink /></p>
          </section>

          <section aria-labelledby="top-h" className="grid gap-3">
            <h2 id="top-h">Top offspring</h2>
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {roll.top.slice(0, 25).map((o, i) => (
                <li key={o.horse} className="grid gap-2 px-4 py-3 md:grid-cols-[32px_1fr_auto] md:items-start md:px-5">
                  <span className="hidden text-[15px] font-semibold text-muted num md:block">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-semibold long-text">{o.recordId ? <Link href={`/records/${o.recordId}`}>{o.horse}</Link> : o.horse}</p>
                    <p className="text-[15px] text-muted">{[o.foalYear ? `Foaled ${o.foalYear}` : null, o.dam ? `out of ${o.dam}` : null].filter(Boolean).join(" · ")}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[14.5px]">
                      <span className="text-muted">Sire on record:</span><TrustChip level={o.parentageTrust} />
                      <span className="text-muted">Strongest result source:</span><TrustChip level={o.best} />
                    </p>
                    <p className="mt-1 text-[14.5px] text-muted">Sources: {o.sources.join(", ")}{o.fromMembers ? ` · ${o.fromMembers} from member uploads` : ""}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 md:flex-col md:items-end">
                    <span className="text-[18px] font-bold num">{o.money ? usd(o.money) : <span className="text-[15px] font-normal text-muted">No checks</span>}</span>
                    <span className="text-[14.5px] text-muted num">{classResults(o.runs)} · {o.placings} placed</span>
                    <WrongButton target={{ kind: "parentage", id: `${key}:${o.horse}`, label: `${o.horse} by ${s.sire_name}`, current: { sire: s.sire_name, dam: o.dam } }} className="-mx-2" />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {roll.notCounted.horses > 0 && (
        <Card tone="cream" className="grid gap-1 text-[15.5px]">
          <p className="font-semibold">Not counted: {classResults(roll.notCounted.results)} for {roll.notCounted.horses} {roll.notCounted.horses === 1 ? "horse" : "horses"}</p>
          <p>They&apos;re left out because {roll.notCounted.why.join(", or ")}. They count once proof is added or the review ends.</p>
        </Card>
      )}
      {published}
      {report}
      <p className="text-[15px] text-muted">
        {s.coverage_note ?? "Covers published results and member uploads matched to this sire."}
        {s.last_pulled_at ? ` Last updated ${day(s.last_pulled_at)}.` : ""}
      </p>
    </div>
  );
}

// Offspring with published results from the results database (barrel, reining, cow horse, racing...).
function PublishedResults({ sire, r }: { sire: string; r: Awaited<ReturnType<typeof countedProgeny>> }) {
  return (
    <section aria-labelledby="pub-h" className="grid gap-3">
      <h2 id="pub-h">Published results</h2>
      {!r.ok ? <ErrorState title={r.offline ? "Published results aren't connected yet" : "Published results can't be read right now"} body={r.error} />
        : !r.data.length ? <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No offspring with published results under this sire name yet.</p>
        : <><FollowButton side={{ kind: "sire", src: "any", ref: sire }} name={sire} /><ProgenyList rows={r.data} money={r.data.reduce((t, x) => t + (x.money ?? 0), 0)} sire={sire} hideSireLink /></>}
    </section>
  );
}

// One figure with what's behind it: the trust mix, the sources, member uploads and pending rows.
function FigureCard({ label, value, f, note, mixLabel, unit }: { label: string; value: string; f: Figure; note?: string; mixLabel?: string; unit?: string }) {
  return (
    <Card className="grid content-start gap-2">
      <p className="text-[14.5px] font-semibold text-muted">{label}</p>
      <p className="text-[28px] font-bold leading-none tracking-[-0.02em] num">{value}</p>
      {note ? <p className="text-[14px] text-muted">{note}</p> : (
        <>
          <p className="text-[14px] font-semibold text-muted">{mixLabel}</p>
          <p className="flex flex-wrap gap-1">{trustMix(f).map((m) => <span key={m.level} className="inline-flex items-center gap-1"><TrustChip level={m.level} compact /><span className="text-[14px] num">× {m.n}</span></span>)}</p>
          <p className="text-[14px] text-muted">{f.sources.slice(0, 3).join(", ")}{f.sources.length > 3 ? ` and ${f.sources.length - 3} more` : ""}</p>
          {(f.fromMembers > 0 || f.pending > 0) && <p className="text-[14px] num">{[f.fromMembers ? `${f.fromMembers} ${unit === "horses" ? "with" : "from"} member uploads` : null, f.pending ? `${f.pending} pending` : null].filter(Boolean).join(" · ")}</p>}
        </>
      )}
    </Card>
  );
}
