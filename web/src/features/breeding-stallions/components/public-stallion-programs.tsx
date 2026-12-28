import Link from "next/link";
import type { StallionPage } from "@/lib/data/stallions";
import { programSlug } from "@/lib/incentives";
import { ErrorState } from "@core/ui/error-state";

type Row = StallionPage["programs"][number];
const YEARS_SHOWN = 8;

export function PublicStallionPrograms({ s }: { s: StallionPage }) {
  // Programs grouped by year, newest first.
  const byYear = new Map<string, Row[]>();
  for (const p of s.programs) byYear.set(p.year, [...(byYear.get(p.year) ?? []), p]);
  const years = [...byYear.keys()].sort((a, b) => b.localeCompare(a));
  return (
    <section aria-labelledby="prog-h" className="grid gap-3">
      <h2 id="prog-h">Incentive programs by year</h2>
      {s.programsState === "error" ? <ErrorState title="Programs can't be read right now" body="Try again in a minute." />
        : !years.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No incentive program lists him{s.programsState === "missing" ? " yet: this part isn't switched on" : ""}. <Link href="/incentives" className="underline">See all programs</Link>.</p>
        : (
          <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {years.slice(0, YEARS_SHOWN).map((y) => (
              <li key={y} className="grid gap-1 px-4 py-3 md:grid-cols-[72px_1fr] md:items-center md:px-5">
                <h3 className="text-[17px] num">{y}</h3>
                <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  {byYear.get(y)!.map((p) => (
                    <li key={p.program} className="inline-flex flex-wrap items-center gap-x-1.5 text-[15.5px]">
                      <Link href={`/incentives/${programSlug(p.program)}`} className="inline-flex min-h-11 items-center font-semibold underline">{p.program}</Link>
                      {p.status && !/^enrolled/i.test(p.status) && <span className="text-muted">({p.status})</span>}
                      {p.source_url && /^https?:\/\//.test(p.source_url) && (
                        <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center rounded-[8px] bg-soft px-1.5 text-[13px] font-semibold text-teal-dark no-underline hover:bg-line">
                          source<span className="sr-only">: {p.program} {y} stallion list (opens in a new tab)</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      <p className="text-[15px] text-muted">From each program&apos;s published stallion list (&ldquo;source&rdquo; opens it). Always check the program&apos;s own rules before you breed. <Link href="/incentives/check">Check a foal&apos;s eligibility</Link>.</p>
    </section>
  );
}
