import { longDate } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import type { FormLine } from "../data/races";
import { ordinal } from "@/lib/social-core";
import type { Race, Runner } from "../domain/race";

type Props = { race: Pick<Race, "source">; runner: Runner; past: FormLine[] | null; share: number | null; line: boolean; finish: number | null };

/** One horse in the field: who rides and trains it, how it has done, and what members picked. `past` is null when it didn't load. */
export function RunnerCard({ race, runner: e, past, share, line, finish }: Props) {
  const who = [e.jockey && `${race.source === "show" ? "Rider" : "Jockey"}: ${e.jockey}`, e.trainer && `Trainer: ${e.trainer}`].filter(Boolean).join(" · ");
  return (
    <li className="rounded-[14px] border border-line bg-card p-3.5">
      <div className="flex flex-wrap items-start gap-3">
        {race.source === "typed" && <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-line bg-side font-bold num">{e.program_no}</span>}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-bold long-text">
            {race.source === "typed" && <span className="sr-only">Program {e.program_no}:</span>}
            <span className={e.scratched ? "line-through" : undefined}>{e.horse_name}</span>
            {e.scratched && <Badge>Scratched</Badge>}
            {finish !== null && <Badge tone="ok">Finished {ordinal(finish)}</Badge>}
          </p>
          <p className="text-[15px] text-muted long-text">{who || (race.source === "show" ? "No rider listed" : "No jockey or trainer listed")}</p>
          {share !== null && <p className="text-[15px] num">{share}% picked it to win</p>}
        </div>
        {line && <span className="text-right"><span className="block text-[13px] text-muted">Program line</span><span className="font-bold num">{e.morning_line ?? "None"}</span></span>}
      </div>
      {!past ? <p className="mt-1 text-[14px] text-muted">Past results didn&rsquo;t load. Reload the page to try again.</p>
        : past.length === 0 ? <p className="mt-1 text-[14px] text-muted">No past results on HorseGPT yet.</p> : (
        <details className="mt-2">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold text-teal-dark">Past results on HorseGPT ({past.length})</summary>
          <ul className="grid gap-1 pb-1 text-[15px]">
            {past.map((p, i) => (
              <li key={i} className="long-text">{[p.place ? ordinal(p.place) : "Ran", `${p.event_name}${p.class_name ? `, ${p.class_name}` : ""}`, p.event_date && longDate(p.event_date), p.time_text].filter(Boolean).join(" · ")}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
