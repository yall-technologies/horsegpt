import Link from "next/link";
import { atHref, timeOrScore } from "@/components/results/format";
import { bestRules } from "@/lib/data/best-rules";
import { TOWNS_SHOWN } from "../config/limits";
import { resultNumbers } from "../data/numbers";
import { factsOf, type Share } from "../domain/facts";
import type { RecordLine } from "../domain/lines";
import { townBests } from "../domain/town-bests";

const box = "rounded-[16px] border border-line bg-card p-4";
const Of = ({ s }: { s: Share }) => <strong className="text-[20px] num">{s.paid} / {s.runs}</strong>;
const Town = ({ name }: { name: string }) => <Link href={atHref("town", name)} className="inline-flex min-h-11 items-center font-semibold underline long-text">{name}</Link>;

/** What stands out in these results: how often it pays lately, checks in a row, the best town, and the best time in each town. */
export async function WorthKnowing({ lines }: { lines: RecordLine[] }) {
  const [n, rules] = await Promise.all([resultNumbers(["results_facts_least", "results_facts_runs"]), bestRules()]);
  const f = n && factsOf(lines, n.results_facts_least, n.results_facts_runs);
  const bests = townBests(lines, rules, TOWNS_SHOWN);
  if (!f && !bests.length) return null;
  return (
    <section aria-labelledby="know-h" className="grid gap-2" data-testid="worth-knowing">
      <h2 id="know-h">Worth knowing</h2>
      {f && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {f.lately && <li className={box}><p className="text-[15px] text-muted">Checks in the latest runs</p><p><Of s={f.lately} /></p></li>}
          {f.inARow > 0 && <li className={box}><p className="text-[15px] text-muted">Checks in a row right now</p><p><strong className="text-[20px] num">{f.inARow}</strong></p></li>}
          {f.town && <li className={box}><p className="text-[15px] text-muted">Gets a check most often in</p><p className="flex flex-wrap items-center gap-x-3"><Town name={f.town.name} /><Of s={f.town} /></p></li>}
        </ul>
      )}
      {bests.length > 0 && (
        <div className={box}>
          <h3 className="text-[17px]">Best time in each town</h3>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {bests.map((b) => <li key={b.town} className="flex items-center justify-between gap-3 border-b border-line py-1"><Town name={b.town} /><span className="text-right"><strong className="num">{timeOrScore(b.time, null)}</strong><span className="block text-[14px] text-muted">{b.sport}</span></span></li>)}
          </ul>
          <p className="mt-2 text-[15px] text-muted">Arenas and patterns differ, so a time only compares within one place.</p>
        </div>
      )}
      {f && <p className="text-[15px] text-muted">Checks are counted only from sources that also list the runs without one.</p>}
    </section>
  );
}
