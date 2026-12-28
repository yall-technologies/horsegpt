// Health: care given with what is due next, and health notes.
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { readLiveFlag } from "@core/policy/live-flag";
import { dueTone, dueWords, longDate } from "@/lib/care-dates";
import { stockLists, stockNumbers } from "../data/rules";
import { careLists, type AnimalFile } from "../data/stock";
import type { Animal, Care } from "../domain/types";
import { careText } from "./animal-lines";
import { CareForm } from "./care-form";
import { NoteForm } from "./note-form";
import { RecordList } from "./record-list";
import { RemoveLine } from "./remove-line";

const TONE = { overdue: "danger", soon: "warn", ok: "neutral" } as const;

export async function AnimalCareTab({ animal, file, today, edit }: { animal: Animal; file: AnimalFile; today: string; edit: boolean }) {
  const [saved, { lists }, numbers, offline] = await Promise.all([careLists(), stockLists(), stockNumbers(), readLiveFlag("stock_offline")]);
  const target = { ids: [animal.id] };
  const due = (c: Care) => c.next_due_on && !c.closed_at
    ? <Badge tone={TONE[dueTone(c.next_due_on, today, numbers.stock_care_soon_days)]}>{`Next due ${longDate(c.next_due_on)}: ${dueWords(c.next_due_on, today)}`}</Badge> : undefined;
  return (
    <div className="grid gap-5">
      {saved.failed && <ErrorState title="Your care lists can't be read right now" body="You can still log one kind of care." />}
      <Card><h2 className="mb-3 text-[17px]">Log care</h2><CareForm target={target} today={today} kinds={lists.care} saved={saved.rows} offline={offline} /></Card>
      <Card><h2 className="mb-3 text-[17px]">Add a health note</h2><NoteForm target={target} today={today} offline={offline} /></Card>
      {file.care.length === 0 && file.notes.length === 0 && !file.partFailed && <EmptyState icon="heart" title="No health records yet" body="Log worming, shots, injuries or anything you notice." />}
      {file.care.length > 0 && (
        <section aria-labelledby="care-h" className="grid gap-2">
          <h2 id="care-h" className="text-[17px]">Care given</h2>
          <RecordList lines={file.care.map((c) => ({ id: c.id, day: c.given_on, text: careText(c), extra: due(c), action: edit ? <RemoveLine row={c.id} table="care" label={`Delete ${c.kind} from ${longDate(c.given_on)}`} /> : undefined }))} />
        </section>
      )}
      {file.notes.length > 0 && (
        <section aria-labelledby="notes-h" className="grid gap-2">
          <h2 id="notes-h" className="text-[17px]">Health notes</h2>
          <RecordList lines={file.notes.map((n) => ({ id: n.id, day: n.noted_on, text: n.note, action: edit ? <RemoveLine row={n.id} table="health" label={`Delete note from ${longDate(n.noted_on)}`} /> : undefined }))} />
        </section>
      )}
    </div>
  );
}
