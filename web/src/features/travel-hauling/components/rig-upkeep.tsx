import { longDate } from "@/lib/care-dates";
import { dropRigCheckAction } from "../actions/drop-rig-check";
import type { RigCheck } from "../data/rigs";
import { current, dueState } from "../domain/upkeep";
import { checkName } from "../domain/rig-words";
import { DueBadge } from "./rig-due-badge";
import { RemoveButton } from "./rig-remove-button";

function Line({ check: c, children }: { check: RigCheck; children?: React.ReactNode }) {
  const facts = [c.done_on ? `Done ${longDate(c.done_on)}` : null, c.due_on ? `Due ${longDate(c.due_on)}` : null,
    c.odometer !== null ? `${c.odometer.toLocaleString("en-US")} miles` : null].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 border-t border-line pt-2">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="long-text">{checkName(c)}</span>{children}</p>
        <p className="text-[15px] text-muted">{facts}</p>
        {c.notes && <p className="long-text text-[15px]">{c.notes}</p>}
      </div>
      <RemoveButton action={dropRigCheckAction} id={c.id} label="Delete" confirmLabel="Tap again to delete" />
    </li>
  );
}

/** The newest line of each part, with late or due soon in words; older lines sit under History. */
export function RigUpkeep({ checks, today, soonDays }: { checks: RigCheck[]; today: string; soonDays: number }) {
  const now = current(checks);
  const older = checks.filter((c) => !now.some((n) => n.id === c.id));
  if (!checks.length) return <p className="text-muted">Nothing written down yet. Add the last thing you checked below.</p>;
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">{now.map((c) => <Line key={c.id} check={c}><DueBadge state={dueState(c.due_on, today, soonDays)} /></Line>)}</ul>
      {older.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">History ({older.length})</summary>
          <ul className="grid gap-2 pt-1">{older.map((c) => <Line key={c.id} check={c} />)}</ul>
        </details>
      )}
    </div>
  );
}
