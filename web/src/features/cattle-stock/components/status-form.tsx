"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { statusAction } from "../actions/set-status";
import { TEXT } from "../config/limits";
import { StockForm } from "./stock-form";
import { TargetFields, type Target } from "./target-fields";

type Props = { target: Target; today: string; statuses: string[]; current?: string; since?: string | null; money: boolean };

function StatusFields({ today, statuses, current, since, money }: Omit<Props, "target">) {
  const id = useId();
  const [status, setStatus] = useState(current ?? statuses[0] ?? "");
  const list = current && !statuses.includes(current) ? [current, ...statuses] : statuses;
  const sold = money && status.trim().toLowerCase() === "sold";
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status" htmlFor={`${id}-s`}>
          <Select id={`${id}-s`} name="status" value={status} onChange={(e) => setStatus(e.target.value)}>{list.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
        </Field>
        <Field label="Since" htmlFor={`${id}-on`}><TextInput id={`${id}-on`} name="on" type="date" defaultValue={since ?? today} max={today} /></Field>
      </div>
      {sold && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="What it sold for" htmlFor={`${id}-paid`} hint="In dollars. Leave empty if you don't want it kept."><TextInput id={`${id}-paid`} name="paid" inputMode="decimal" maxLength={TEXT.tag} autoComplete="off" aria-describedby={`${id}-paid-hint`} /></Field>
          <Field label="Who bought it" htmlFor={`${id}-buyer`}><TextInput id={`${id}-buyer`} name="buyer" maxLength={TEXT.line} autoComplete="off" /></Field>
        </div>
      )}
      <Field label="Note (optional)" htmlFor={`${id}-note`} hint={sold ? "The note is not kept when you fill in a price or a buyer." : undefined}>
        <TextInput id={`${id}-note`} name="note" maxLength={TEXT.note} autoComplete="off" aria-describedby={sold ? `${id}-note-hint` : undefined} />
      </Field>
    </>
  );
}

/** Sets a status for one animal or several. */
export function StatusForm({ target, ...fields }: Props) {
  // Only single animals can be picked here: the status save does not take a whole herd.
  const who: Target = "rows" in target ? { rows: target.rows, herds: [] } : target;
  // The form empties itself after a save, so the fields start over with it.
  const [round, setRound] = useState(0);
  return (
    <StockForm action={statusAction} submit="Save status" variant="secondary" onDone={() => setRound((n) => n + 1)}>
      <TargetFields target={who} />
      <StatusFields key={`${round}|${fields.current ?? ""}|${fields.since ?? ""}`} {...fields} />
    </StockForm>
  );
}
