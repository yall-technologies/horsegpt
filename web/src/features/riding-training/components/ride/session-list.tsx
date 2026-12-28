import Link from "next/link";
import { Icon } from "@core/ui/icons";
import { shortDate } from "@/lib/care-dates";
import type { TrainingLog } from "../../data/rides";
import { rideList } from "../../data/lists";
import { entryLabel } from "../../domain/ride-lists";
import { HOW_LABEL, KIND_LABEL, distWords, minutesWords, runWords, type Units } from "../../domain/ride-core";

// Sessions, newest first. Each row opens the session.
export async function SessionList({ rows, names, units, today }: { rows: TrainingLog[]; names: Map<string, string>; units: Units; today: string }) {
  const dayTypes = (await rideList("day_type")).rows;
  return (
    <ul className="grid gap-2" aria-label="Sessions">
      {rows.map((l) => {
        const bits = [
          l.minutes ? minutesWords(l.minutes) : null,
          l.distance_m ? distWords(l.distance_m, units) : null,
          l.run_time_ms ? runWords(l.run_time_ms) : null,
          l.how_it_went ? HOW_LABEL[l.how_it_went] : null,
        ].filter(Boolean);
        return (
          <li key={l.id}>
            <Link href={`/ride/${l.id}`} className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal">
                <Icon name={l.source === "gps" ? "pin" : l.kind === "fitness" ? "user" : l.kind === "rest" ? "clock" : "horse"} size={20} />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-semibold long-text">
                  {entryLabel(dayTypes, l.day_type) ?? KIND_LABEL[l.kind] ?? l.kind}{l.animal_id && names.get(l.animal_id) ? ` · ${names.get(l.animal_id)}` : ""}{l.source === "gps" ? " · GPS" : ""}
                </span>
                <span className="text-[15px] text-muted long-text">{[shortDate(l.on_date, today), ...bits].join(" · ")}</span>
                {l.what && <span className="text-[15px] text-muted long-text">{l.what}</span>}
              </span>
              <Icon name="chevronRight" className="shrink-0 text-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
