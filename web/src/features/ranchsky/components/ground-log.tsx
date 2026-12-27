import { Badge, Card } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { TripRemove } from "@features/travel-hauling/server";
import { dropNoteAction } from "../actions/drop-note";
import { groundNotes, rainSince } from "../data/ground-notes";
import { NOTE_KINDS, rainTotals } from "../domain/ground-log";
import { NoteForm } from "./note-form";

const YEAR_CHARS = 4;

export async function GroundLog({ today }: { today: string }) {
  const [log, rain] = await Promise.all([groundNotes(), rainSince(`${today.slice(0, YEAR_CHARS)}-01-01`)]);
  const total = rainTotals(rain, today);
  return (
    <section aria-label="Rain and ground log" className="grid gap-3">
      <h2 className="text-[22px]">Rain and ground log</h2>
      <p className="text-muted">Write down what fell and how the ground is. Only you see it.</p>
      {total.year > 0 && <p><span className="font-semibold">Rain you wrote down:</span> {total.month} in this month, {total.year} in this year.</p>}
      <Card className="grid gap-3"><h3 className="text-[18px]">Add to the log</h3><NoteForm today={today} /></Card>
      {log.failed && <p role="alert" className="error-box">Your log didn&rsquo;t load. Reload the page.</p>}
      {!log.failed && log.rows.length === 0 && <p className="text-muted">Nothing written down yet.</p>}
      {log.rows.length > 0 && (
        <ul aria-label="Log" className="grid gap-3">
          {log.rows.map((n) => (
            <li key={n.id}>
              <Card className="grid gap-2">
                <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{longDate(n.day)}</span><Badge>{NOTE_KINDS[n.kind]}</Badge>{n.inches !== null && <Badge tone="teal">{n.inches} in</Badge>}</p>
                {n.where && <p className="long-text text-muted">{n.where}</p>}
                {n.note !== `${n.inches} in` && <p className="long-text whitespace-pre-line">{n.note}</p>}
                <TripRemove action={dropNoteAction} fields={{ note: n.id }} label="Delete note" confirmLabel="Tap again to delete this note" />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
