import { DeskForm } from "@core/desk/desk-form";
import { Rows } from "@core/desk/bits";
import { longDate } from "@/lib/care-dates";
import { dropEntry } from "../actions/drop-entry";
import type { Entry } from "../data/books";
import { hoursText, money } from "../domain/format";

const SOURCES: Record<string, string> = { ride: "From your rides", barn: "From barn hours", money: "From your spending" };

/** Lines of one kind. A family can take off any line a leader hasn't checked. */
export function EntryList({ label, entries, canDrop }: { label: string; entries: Entry[]; canDrop: boolean }) {
  return (
    <Rows label={label}>
      {entries.map((e) => (
        <li key={e.id} className="grid gap-1 p-4">
          <h3 className="text-[16px] long-text">{e.what}</h3>
          <p>{[longDate(e.day), e.minutes && hoursText(e.minutes), e.cents && money(Number(e.cents)), e.place].filter(Boolean).join(". ")}</p>
          {SOURCES[e.source] && <p className="text-[14.5px] text-muted">{SOURCES[e.source]}</p>}
          {e.checked_at && <p className="text-[14.5px] text-muted">Checked by {e.checked_name ?? "a leader"}</p>}
          {e.refused_at && <p className="text-[14.5px] text-muted">A leader said this one doesn&rsquo;t count.</p>}
          {canDrop && !e.checked_at && <DeskForm action={dropEntry} submit="Take off" variant="secondary" small hidden={{ entry: e.id }} />}
        </li>
      ))}
    </Rows>
  );
}
