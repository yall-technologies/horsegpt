import { OfficeForm } from "@/components/producer/office-form";
import type { Entry, Klass } from "@/lib/data/producer";
import { togetherAction } from "../actions/draw-together";
import { summaryClass } from "./section";

const who = (e: Entry) => `${e.rider_name ?? "Rider"} · ${e.horse_name ?? "Horse"}`;

/** Riders who asked to be drawn side by side. */
export function DrawFriends({ eventId, k, live, max }: { eventId: string; k: Klass; live: Entry[]; max: number }) {
  const groups = [...new Set(live.flatMap((e) => (e.buddy_group ? [e.buddy_group] : [])))].map((g) => live.filter((e) => e.buddy_group === g));
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className={summaryClass}>Draw friends together<span className="sr-only">: {k.name}</span></summary>
      <div className="grid gap-3 py-2">
        <p className="text-[15px] text-muted"><span>Tick 2 or more. The most in one group: </span>{max}. <span>It counts the next time you draw.</span></p>
        {groups.length > 0 && (
          <ul className="grid gap-2">
            {groups.map((g) => (
              <li key={g[0]?.buddy_group} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side p-3">
                <span className="min-w-0 flex-1">{g.map(who).join(", ")}</span>
                <OfficeForm action={togetherAction} hidden={{ event: eventId, apart: "1", group: g.map((e) => e.id).join(",") }} variant="ghost" size="sm" reset={false} inline
                  label={`Let them draw apart: ${g.map(who).join(", ")}`} submit={<>Let them draw apart<span className="sr-only">: {g.map(who).join(", ")}</span></>} />
              </li>
            ))}
          </ul>
        )}
        <OfficeForm action={togetherAction} hidden={{ event: eventId }} variant="secondary" label={`Draw friends together in ${k.name}`} submit={<>Draw them together<span className="sr-only">: {k.name}</span></>}>
          <fieldset className="grid">
            <legend className="sr-only">Entries in {k.name}</legend>
            {live.map((e) => <label key={e.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="entry" value={e.id} className="h-5 w-5 shrink-0" /><span>{who(e)}</span></label>)}
          </fieldset>
        </OfficeForm>
      </div>
    </details>
  );
}
