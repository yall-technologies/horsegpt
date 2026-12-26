import Link from "next/link";
import { LiveSearch } from "@/components/results/live-search";
import { ResultsTabs } from "@/components/results/results-tabs";
import { SRC_LABEL } from "@/components/results/format";
import { bestResults } from "@/lib/best-results";
import { bestRules } from "@/lib/data/best-rules";
import { allResultsFor } from "@/lib/data/event-pages";
import { findResults } from "@/lib/data/results-read";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { compareHref, readSide, sideText, type Side } from "../domain/compare-side";
import { ratesOf } from "../domain/compare";
import { CompareTable, type Compared } from "./compare-table";

const MIN_SEARCH = 2;

async function load(side: Side): Promise<Compared | null> {
  const [got, rules] = await Promise.all([allResultsFor(side.kind, side.src, side.ref), bestRules()]);
  if (!got.ok) return null;
  const lines = got.data;
  const name = (side.kind === "horse" ? lines.find((l) => l.horse)?.horse : lines.find((l) => l.rider)?.rider) ?? side.ref;
  return { side, name, lines, rates: ratesOf(lines), bests: bestResults(lines, rules).bests };
}

async function Choose({ a, q }: { a: Side | null; q: string }) {
  const found = q.length >= MIN_SEARCH ? await findResults(q) : null;
  const hits = found?.ok ? found.data.filter((h) => !a || (h.kind === a.kind && !(h.src === a.src && h.ref === a.ref))) : [];
  return (
    <section className="grid gap-3">
      <LiveSearch value={q} label={!a ? "Who do you want to compare?" : a.kind === "horse" ? "Compare with which horse?" : "Compare with which rider?"} placeholder="Type a name" extra={a ? { a: sideText(a) } : undefined} />
      {found && !found.ok && <ErrorState title="The search didn't work" body={found.error} />}
      {found?.ok && !hits.length && <p role="status" className="rounded-[16px] border border-line bg-card p-4">Nobody by that name has results here. Try another spelling.</p>}
      {hits.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="compare-hits">
          {hits.map((h) => {
            const side: Side = { kind: h.kind, src: h.src, ref: h.ref };
            return (
              <li key={sideText(side)}><Link href={a ? compareHref(a, side) : compareHref(side)} className="grid min-h-14 content-center px-4 py-2 text-ink no-underline hover:bg-side">
                <span className="font-semibold underline long-text">{h.name}</span>
                <span className="text-[14.5px] text-muted">{[h.kind === "horse" ? "Horse" : "Rider", SRC_LABEL[h.src]].join(" · ")}</span>
              </Link></li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Two horses, or two riders, side by side. The address holds both, so a comparison can be shared. */
export async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; q?: string }> }) {
  const p = await searchParams;
  const a = readSide(p.a);
  const other = readSide(p.b);
  const b = a && other?.kind === a.kind ? other : null;
  const [first, second] = await Promise.all([a ? load(a) : null, b ? load(b) : null]);
  const failed = (a && !first) || (b && !second);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Compare results" sub={first && !b ? `${first.name} next to another ${first.side.kind}` : "Two horses or two riders, side by side"} />
      <ResultsTabs current="find" />
      {failed && <ErrorState title="These results didn't load" body="Try again in a minute." />}
      {!failed && first && second && <CompareTable a={first} b={second} />}
      {!failed && a && b && <p><Link href={compareHref(a)} className="inline-flex min-h-12 items-center font-semibold underline">Pick someone else</Link></p>}
      {!failed && !b && <Choose a={a} q={(p.q ?? "").trim()} />}
    </div>
  );
}
