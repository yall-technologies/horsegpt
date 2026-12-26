import { count, day } from "@/components/results/format";
import { call } from "@/lib/data/results-read";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { resultNumbers } from "../data/numbers";
import { freshness, type SourceLatest } from "../domain/freshness";

const sources = () => call<SourceLatest>("horsegpt_source_latest", {}, (s) => ({ ...s, events: Number(s.events) }));

async function checked() {
  const [got, n] = await Promise.all([sources(), resultNumbers(["results_stale_days"])]);
  return got.ok ? { ok: true as const, rows: freshness(got.data, n?.results_stale_days ?? null, Date.now()) } : got;
}

/** The newest show we hold from each source, so nobody takes a gap for a day off. */
export async function SourceFreshness() {
  const got = await checked();
  return (
    <section aria-labelledby="fresh-h" className="grid gap-2">
      <h2 id="fresh-h" className="text-[19px]">How fresh each source is</h2>
      {!got.ok ? <ErrorState title="We couldn't check the sources" body={got.error} /> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="freshness">
          {got.rows.map((s) => (
            <li key={s.src} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 md:px-5">
              <span className="min-w-0 flex-1"><span className="block font-semibold">{s.name}</span>
                <span className="block text-[14.5px] text-muted"><span>Newest show:</span> <span className="num">{day(s.latest)}</span></span></span>
              <span className="text-[15px] num">{count(s.events)} events</span>
              {s.quiet && <Badge tone="warn">Quiet</Badge>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[15px] text-muted">Quiet means nothing newer has come in for a while. Results from the last days can be missing.</p>
    </section>
  );
}
