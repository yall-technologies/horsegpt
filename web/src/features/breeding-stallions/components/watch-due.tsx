import { longDate } from "@/lib/care-dates";
import { bredDayFor, countdown, firstHours, type BreedingRules } from "@/lib/breeding/dates";
import type { Watch } from "../services/load-watches";

/** Her due date, the countdown and what the foal should do in the first hours. */
export function WatchDue({ watch, rules, today }: { watch: Watch; rules: BreedingRules; today: string }) {
  const count = watch.due_on && !watch.foaled_on ? countdown(bredDayFor(watch.due_on, rules), today, rules) : null;
  return (
    <section aria-labelledby="due-h" className="grid gap-2 rounded-[16px] border border-line bg-card px-4 py-4 md:px-5">
      <h2 id="due-h">{watch.foaled_on ? "She has foaled" : "Due date"}</h2>
      {watch.foaled_on ? <p className="text-[19px] num">Foaled {longDate(watch.foaled_on)}.</p>
        : watch.due_on ? (
          <>
            <p className="text-[24px] font-bold num">{count?.words}</p>
            <p className="text-muted num">Due {longDate(watch.due_on)}</p>
          </>
        ) : <p className="text-muted">No breeding date is saved yet, so there is no due date. Add it on her breeding timeline.</p>}
      <p><span className="font-semibold">First hours: </span>{firstHours(rules)}</p>
    </section>
  );
}
