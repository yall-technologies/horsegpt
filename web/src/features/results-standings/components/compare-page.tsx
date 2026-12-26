import Link from "next/link";
import { ResultsTabs } from "@/components/results/results-tabs";
import { bestResults } from "@/lib/best-results";
import { bestRules } from "@/lib/data/best-rules";
import { allResultsFor } from "@/lib/data/event-pages";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { compareHref, readSide, sideText, type Side } from "../domain/compare-side";
import { ratesOf } from "../domain/compare";
import { CompareTable, type Compared } from "./compare-table";
import { NameSearch } from "./name-search";

async function load(side: Side): Promise<Compared | null> {
  const [got, rules] = await Promise.all([allResultsFor(side.kind, side.src, side.ref), bestRules()]);
  if (!got.ok) return null;
  const lines = got.data;
  const name = (side.kind === "horse" ? lines.find((l) => l.horse)?.horse : lines.find((l) => l.rider)?.rider) ?? side.ref;
  return { side, name, lines, rates: ratesOf(lines), bests: bestResults(lines, rules).bests };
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
      {!failed && !b && <NameSearch q={(p.q ?? "").trim()} extra={a ? { a: sideText(a) } : undefined} href={(s) => (a ? compareHref(a, s) : compareHref(s))}
        label={!a ? "Who do you want to compare?" : a.kind === "horse" ? "Compare with which horse?" : "Compare with which rider?"} fits={(s) => !a || (s.kind === a.kind && sideText(s) !== sideText(a))} />}
    </div>
  );
}
