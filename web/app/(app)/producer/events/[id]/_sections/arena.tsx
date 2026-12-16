import { eventUpdates } from "@/lib/data/producer";
import { ARENA_STATUS, label, whenIn } from "@/lib/producer-core";
import { Card } from "@/components/ui/card";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { arenaStatusAction } from "../../../office-actions";

const KIND_WORDS: Record<string, string> = { up_next: "Up next", message: "Message", results_posted: "Results posted", ...Object.fromEntries(ARENA_STATUS) };

// Live arena status: what riders see on the event's live board.
export async function ArenaCard({ eventId, status, note, at, tz }: { eventId: string; status: string | null; note: string | null; at: string | null; tz: string }) {
  const ups = await eventUpdates(eventId, 4);
  return (
    <Card tone="cream" className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[19px]">Arena status</h2>
        <p className="text-[15px]">{status ? <><strong>{label(ARENA_STATUS, status)}</strong>{note ? `: ${note}` : ""} <span className="text-muted">({whenIn(at, tz, false)})</span></> : "Nothing posted yet."}</p>
      </div>
      <OfficeForm action={arenaStatusAction} hidden={{ event: eventId }} submit="Post to riders" inline label="Post arena status">
        <Field label="Status" htmlFor="ar-status" className="min-w-[12rem] flex-1">
          <Select id="ar-status" name="status" defaultValue={status ?? "on_time"}>
            {ARENA_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            <option value="up_next">Up next (message)</option>
            <option value="message">Other message</option>
          </Select>
        </Field>
        <Field label="Note for riders (optional)" htmlFor="ar-note" className="min-w-[14rem] flex-[2]">
          <TextInput id="ar-note" name="note" maxLength={300} placeholder="For example: about 20 minutes behind" />
        </Field>
      </OfficeForm>
      {ups.rows.length > 0 && (
        <ul className="grid gap-1 text-[15px]" aria-label="Recent posts">
          {ups.rows.map((u) => <li key={u.id}><span className="text-muted num">{whenIn(u.created_at, tz, false)}</span> · {KIND_WORDS[u.kind] ?? u.kind}{u.message ? `: ${u.message}` : ""}</li>)}
        </ul>
      )}
    </Card>
  );
}
