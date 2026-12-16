import { drawList, eventClasses, eventEntries } from "@/lib/data/producer";
import { CLASS_STATUS } from "@/lib/producer-core";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { DrawTable } from "./draw-table";
import { drawAction } from "../../../office-actions";

const DRAWN = ["drawn", "running", "results_in", "final"];

export async function DrawSection({ eventId, tz }: { eventId: string; tz: string; pick?: string }) {
  const [classes, entries] = await Promise.all([eventClasses(eventId), eventEntries(eventId)]);
  if (classes.state === "error") return <ErrorState title="Classes can't be read right now" body="Try again in a minute." />;
  if (!classes.rows.length) return <EmptyState icon="flag" title="No classes to draw" body="Add classes and entries first." action={{ label: "Add classes", href: `/producer/events/${eventId}?tab=classes` }} />;
  const lists = await Promise.all(classes.rows.map((c) => (DRAWN.includes(c.status) ? drawList(c.id) : Promise.resolve(null))));
  return (
    <div className="grid gap-6">
      <p className="text-[15.5px]">The draw is random and keeps one rider&apos;s horses apart. Add seconds per run to print ride times, and a drag every so many runs.</p>
      {classes.rows.map((c, i) => {
        const n = entries.rows.filter((e) => e.class_id === c.id && !["scratched", "cancelled"].includes(e.status)).length;
        const list = lists[i];
        const canDraw = ["open", "closed", "drawn"].includes(c.status);
        return (
          <section key={c.id} aria-labelledby={`dr-${c.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-start gap-2">
              <h2 id={`dr-${c.id}`} className="min-w-0 flex-1 text-[19px]">{c.name} <span className="text-[15px] font-normal text-muted">({n} entries)</span></h2>
              <Badge tone={DRAWN.includes(c.status) ? "ok" : "neutral"}>{CLASS_STATUS[c.status] ?? c.status}</Badge>
            </div>
            {canDraw && n > 0 && (
              <OfficeForm action={drawAction} hidden={{ event: eventId, class: c.id }} submit={<>{c.status === "drawn" ? "Draw again" : "Draw"}<span className="sr-only"> {c.name}</span></>} label={`Draw ${c.name}`}>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Field label="Runs between one rider's horses" htmlFor={`g-${c.id}`}><TextInput id={`g-${c.id}`} name="gap" inputMode="numeric" defaultValue="3" /></Field>
                  <Field label="Seconds per run (optional)" htmlFor={`sp-${c.id}`}><TextInput id={`sp-${c.id}`} name="seconds" inputMode="numeric" placeholder="90" /></Field>
                  <Field label="Drag every (runs)" htmlFor={`de-${c.id}`}><TextInput id={`de-${c.id}`} name="drag_every" inputMode="numeric" placeholder="5" /></Field>
                  <Field label="Drag takes (minutes)" htmlFor={`dm-${c.id}`}><TextInput id={`dm-${c.id}`} name="drag_minutes" inputMode="numeric" defaultValue="10" /></Field>
                </div>
                {!c.starts_at && <p className="text-[15px] text-muted">Ride times need the class start time (set it under Classes).</p>}
              </OfficeForm>
            )}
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
          </section>
        );
      })}
    </div>
  );
}
