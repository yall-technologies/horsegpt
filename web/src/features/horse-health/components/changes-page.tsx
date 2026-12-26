import { ActionForm } from "@/components/community/action-form";
import { longDate } from "@/lib/care-dates";
import { callName, type Horse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { putBackRecordAction } from "../actions/put-back-record";
import { removedRecords } from "../data/history";
import { healthNumbers } from "../data/numbers";
import { viewerOf } from "../data/viewer";
import { dayTimeWords } from "../domain/day-time";
import { copyTitle, type HistoryRow } from "../domain/history";
import { HorsePageFrame } from "./horse-page-frame";

/** Records taken off a horse: who took each one off, when and why, with a way to put it back. */
export async function ChangesPage({ horse }: { horse: Horse }) {
  const name = callName(horse);
  const [{ health_records_shown: most }, viewer, tz] = await Promise.all([healthNumbers(), viewerOf(horse.id), getTz()]);
  const gone = await removedRecords(horse.id, most);
  return (
    <HorsePageFrame animalId={horse.id} name={name} title="Taken-off records" sub={`Health records somebody took off ${name}. Nothing here counts toward what's due.`}>
      {gone.state !== "ok" ? <ErrorState title="These records didn't load." body="It may be a weak signal. Reload the page to try again." />
        : !gone.rows.length ? <EmptyState icon="check" title="Nothing has been taken off" body="If a record is wrong, open it on the horse's page and tap Change, then Take off." />
        : <ul className="grid max-w-3xl gap-3">{gone.rows.map((r) => <Gone key={r.id} row={r} when={dayTimeWords(r.changed_at, tz)} animalId={horse.id} canPutBack={viewer.canEdit} />)}</ul>}
    </HorsePageFrame>
  );
}

function Gone({ row, when, animalId, canPutBack }: { row: HistoryRow; when: string; animalId: string; canPutBack: boolean }) {
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div>
        <h2 className="text-[18px] long-text">{copyTitle(row.before)}</h2>
        <p className="num text-[15px] text-muted">From {longDate(row.before.occurred_on)}</p>
      </div>
      <p className="long-text">{row.who ?? "Someone on the team"} took it off {when}.{row.reason ? ` Why: ${row.reason}` : ""}</p>
      {canPutBack && <ActionForm action={putBackRecordAction} submit={<>Put it back<span className="sr-only">: {copyTitle(row.before)}</span></>} variant="secondary" hidden={{ id: row.id, horse: animalId }} />}
    </li>
  );
}
