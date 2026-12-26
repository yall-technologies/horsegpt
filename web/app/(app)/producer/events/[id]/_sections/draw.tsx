import { drawList, eventClasses, eventEntries } from "@/lib/data/producer";
import { CLASS_STATUS } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { DrawTable } from "./draw-table";
import { drawAction } from "../../../office-actions-run";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { DrawHistory, DrawTools, classesWithRuns, takesRuns } from "@features/producer-office/server";

const DRAWN = ["drawn", "running", "results_in", "final"];

export async function DrawSection({ eventId, tz }: { eventId: string; tz: string; pick?: string }) {
  const [classes, entries, runs, set, canTell] = await Promise.all([eventClasses(eventId), eventEntries(eventId), classesWithRuns(eventId),
    liveNumbers(["producer_draw_gap", "producer_run_seconds", "producer_drag_every", "producer_drag_minutes", "producer_buddy_max"]), readLiveFlag("producer_draw_notices")]);
  if (classes.state === "error") return <ErrorState title="Classes can't be read right now" body="Try again in a minute." />;
  if (!classes.rows.length) return <EmptyState icon="flag" title="No classes to draw" body="Add classes and entries first." action={{ label: "Add classes", href: `/producer/events/${eventId}?tab=classes` }} />;
  const lists = await Promise.all(classes.rows.map((c) => (DRAWN.includes(c.status) ? drawList(c.id) : Promise.resolve(null))));
  return (
    <div className="grid gap-6">
      <p className="text-[15.5px]">The draw is random and keeps one rider&apos;s horses apart. Seconds per run give ride times. Leave a box empty to skip it.</p>
      {classes.rows.map((c, i) => {
        const n = entries.rows.filter((e) => e.class_id === c.id && !["scratched", "cancelled"].includes(e.status)).length;
        const list = lists[i];
        const source = takesRuns(c.rides_as) ? classes.rows.find((x) => x.id === c.rides_on) : undefined;
        const canDraw = !source && ["open", "closed", "drawn"].includes(c.status) && !runs.failed && !runs.ids.has(c.id);
        // A class that was drawn before keeps what was used then, empty boxes too.
        const saved = c.draw_gap != null;
        const start = {
          gap: c.draw_gap ?? set.producer_draw_gap, seconds: saved ? c.pace_seconds ?? "" : set.producer_run_seconds,
          every: saved ? c.drag_every ?? "" : set.producer_drag_every, minutes: c.drag_minutes ?? set.producer_drag_minutes,
        };
        return (
          <section key={c.id} aria-labelledby={`dr-${c.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-start gap-2">
              <h2 id={`dr-${c.id}`} className="min-w-0 flex-1 text-[19px]">{c.name} <span className="text-[15px] font-normal text-muted">({n} entries)</span></h2>
              <Badge tone={DRAWN.includes(c.status) ? "ok" : "neutral"}>{CLASS_STATUS[c.status] ?? c.status}</Badge>
            </div>
            {source && <p className="text-[15.5px]"><span>Takes its runs from </span><strong>{source.name}</strong><span>. It needs no draw.</span></p>}
            {c.rides_as === "short_go" && <p className="text-[15.5px]">The short go runs slowest to fastest.</p>}
            {canDraw && n > 0 && (
              <OfficeForm action={drawAction} hidden={{ event: eventId, class: c.id }} submit={<>{c.status === "drawn" ? "Draw again" : "Draw"}<span className="sr-only"> {c.name}</span></>} label={`Draw ${c.name}`}>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Field label="Runs between one rider's horses" htmlFor={`g-${c.id}`}><TextInput id={`g-${c.id}`} name="gap" inputMode="numeric" defaultValue={start.gap} /></Field>
                  <Field label="Seconds per run (optional)" htmlFor={`sp-${c.id}`}><TextInput id={`sp-${c.id}`} name="seconds" inputMode="numeric" defaultValue={start.seconds} /></Field>
                  <Field label="Drag every (runs)" htmlFor={`de-${c.id}`}><TextInput id={`de-${c.id}`} name="drag_every" inputMode="numeric" defaultValue={start.every} /></Field>
                  <Field label="Drag takes (minutes)" htmlFor={`dm-${c.id}`}><TextInput id={`dm-${c.id}`} name="drag_minutes" inputMode="numeric" defaultValue={start.minutes} /></Field>
                </div>
                {!c.starts_at && <p className="text-[15px] text-muted">Ride times need the class start time (set it under Classes).</p>}
              </OfficeForm>
            )}
            {!source && runs.ids.has(c.id) && <p className="text-[15.5px] text-muted">Runs are saved, so this class can&apos;t be drawn again. Move riders one at a time.</p>}
            {canDraw && n === 0 && <p className="text-[15.5px] text-muted">No entries to draw yet.</p>}
            {list && (list.state === "ok" && list.rows.length ? (
              <>
                <DrawTable rows={list.rows} tz={tz} caption={`Order of go for ${c.name}`} />
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={`/print/draw/${c.id}`} variant="secondary" size="sm" icon="doc" target="_blank">Print the draw<span className="sr-only"> for {c.name}</span></ButtonLink>
                  <ButtonLink href={`/producer/events/${eventId}/score/${c.id}`} variant="primary" size="sm">Score this class<span className="sr-only">: {c.name}</span></ButtonLink>
                </div>
              </>
            ) : <p className="text-[15.5px] text-muted">The drawn list can&apos;t be shown right now.</p>)}
            {!source && <DrawTools eventId={eventId} k={c} entries={entries.rows.filter((e) => e.class_id === c.id)} buddyMax={set.producer_buddy_max} canTell={canTell} />}
            {!source && DRAWN.includes(c.status) && <DrawHistory classId={c.id} name={c.name} tz={tz} />}
          </section>
        );
      })}
    </div>
  );
}
