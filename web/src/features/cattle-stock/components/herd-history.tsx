import { longDate } from "@/lib/care-dates";
import type { HeadCheck, Move } from "../domain/types";

const ROW = "rounded-[12px] border border-line bg-card px-3 py-2 long-text";

/** Where the herd has been, and what each head check found. */
export function HerdHistory({ moves, movesFailed, checks, checksFailed, tags }: { moves: Move[]; movesFailed: boolean; checks: HeadCheck[]; checksFailed: boolean; tags: Map<string, string> }) {
  const named = (ids: string[]) => ids.map((i) => (tags.has(i) ? `tag ${tags.get(i)}` : "an animal no longer on your list")).join(", ");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section aria-labelledby="moves-h" className="grid content-start gap-2">
        <h2 id="moves-h" className="text-[17px]">Moves</h2>
        {movesFailed ? <p className="text-error">The moves can&apos;t be read right now. Nothing is lost.</p> : moves.length === 0 ? <p className="text-muted">No moves written down yet.</p> : (
          <ul className="grid gap-2">{moves.map((m) => <li key={m.id} className={ROW}><span className="font-semibold">{longDate(m.moved_on)}</span> · {m.head} head {m.from_place ? `from ${m.from_place} ` : ""}to {m.to_place}</li>)}</ul>
        )}
      </section>
      <section aria-labelledby="checks-h" className="grid content-start gap-2">
        <h2 id="checks-h" className="text-[17px]">Head checks</h2>
        {checksFailed ? <p className="text-error">The checks can&apos;t be read right now. Nothing is lost.</p> : checks.length === 0 ? <p className="text-muted">No checks written down yet.</p> : (
          <ul className="grid gap-2">
            {checks.map((c) => (
              <li key={c.id} className={ROW}>
                <p><span className="font-semibold">{longDate(c.checked_on)}</span> · {c.seen.length} seen</p>
                {c.missing.length > 0 ? <p className="font-semibold text-error">Missing: {named(c.missing)}</p> : <p>Nobody missing.</p>}
                {c.problems.length > 0 && <p>Problem: {named(c.problems)}</p>}
                {c.notes && <p className="text-muted">{c.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
