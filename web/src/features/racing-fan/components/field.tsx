import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import { FIELD_SHOWN, PERCENT } from "../config/limits";
import type { FormLine, Share } from "../data/races";
import { mayBeThisRace, type Race, type Runner } from "../domain/race";
import { RunnerCard } from "./runner-card";

type Props = { race: Race; runners: Loaded<Runner>; form: Loaded<FormLine>; shares: Share[]; closed: boolean; line: boolean; hidden: boolean; canRun: boolean };

/** Every horse in the race, with the share of winner picks once picks have closed. */
export function Field({ race, runners, form, shares, closed, line, hidden, canRun }: Props) {
  const past = new Map<string, FormLine[]>();
  // With results hidden, a show's own result for this race must not turn up under "past results".
  for (const f of form.rows) if (!hidden || !mayBeThisRace(race, f)) past.set(f.entry_id, [...(past.get(f.entry_id) ?? []), f]);
  const members = shares.find((s) => s.entry_id === null)?.total;
  const winShares = new Map(shares.flatMap((s) => (s.entry_id && s.total ? [[s.entry_id, Math.round(((s.picks ?? 0) / s.total) * PERCENT)] as const] : [])));
  const card = (e: Runner) => <RunnerCard key={e.id} race={race} runner={e} past={form.state === "error" ? null : past.get(e.id) ?? []} line={line}
    share={closed && !e.scratched && winShares.size ? (winShares.get(e.id) ?? 0) : null} finish={hidden ? null : e.finish_pos} />;
  const rows = runners.rows;
  return (
    <section aria-labelledby="field-h" className="grid gap-3">
      <h2 id="field-h" className="text-[19px]">The field</h2>
      {!closed && members !== undefined && members > 0 && <p className="text-muted num">{members} {members === 1 ? "member" : "members"} picked so far</p>}
      {runners.state === "error" ? <ErrorState title="The horses didn't load." body="It may be a weak signal. Reload the page to try again." />
        : runners.state === "missing" ? <EmptyState title="Horses aren't switched on yet" body="Nothing was lost. Try again later." />
        : rows.length === 0 ? <EmptyState title="No horses yet" body={canRun ? "Add the horses under Run this race." : "Come back once the horses are added."} /> : (
          <>
            <ul className="grid gap-2">{rows.slice(0, FIELD_SHOWN).map(card)}</ul>
            {rows.length > FIELD_SHOWN && (
              <details>
                <summary className="min-h-12 cursor-pointer py-3 font-semibold text-teal-dark">Show all {rows.length}</summary>
                <ul className="grid gap-2">{rows.slice(FIELD_SHOWN).map(card)}</ul>
              </details>
            )}
          </>
        )}
    </section>
  );
}
