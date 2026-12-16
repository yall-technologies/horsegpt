"use client";
import { useActionState, useId, useState } from "react";
import { changeItemAction, removeItemAction, restoreItemAction, type FormResult } from "@/app/(app)/care/actions";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Field, TextInput } from "./fields";

function Msg({ r, className }: { r: FormResult; className?: string }) {
  if (!r) return null;
  return <p role="status" aria-live="polite" className={cx("rounded-[12px] border px-3 py-2 text-[15px]", r.ok ? "border-ok-line bg-ok-soft" : "border-error-line bg-error-soft", className)}>{r.message}</p>;
}

const OFFLINE: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing changed: try again when you're back online." };
const safe = (fn: (p: FormResult, f: FormData) => Promise<FormResult>) => async (p: FormResult, f: FormData) => {
  try { return await fn(p, f); } catch { return OFFLINE; }
};

// Change or remove one calendar item, on any day (not only today). Remove archives it, with Undo.
export function ItemActions({ id, title, on }: { id: string; title: string; on: string }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [changed, change, changing] = useActionState<FormResult, FormData>(safe(changeItemAction), null);
  const [removed, remove, removing] = useActionState<FormResult, FormData>(safe(removeItemAction), null);
  const [restored, restore, restoring] = useActionState<FormResult, FormData>(safe(restoreItemAction), null);
  const gone = removed?.ok && !restored?.ok;

  if (gone) {
    return (
      <form action={restore} className="mt-1 flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <p role="status" className="text-[15px]">Removed: {title}.</p>
        <Button type="submit" size="sm" disabled={restoring}>Undo</Button>
        {restored && !restored.ok && <Msg r={restored} />}
      </form>
    );
  }
  return (
    <div className="mt-1 grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" icon="pencil" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Change<span className="sr-only">: {title}</span></Button>
        <form action={remove}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" size="sm" variant="ghost" icon="trash" disabled={removing}
            onClick={(e) => { if (!armed) { e.preventDefault(); setArmed(true); setTimeout(() => setArmed(false), 5000); } }}>
            {armed ? "Tap again to remove" : "Remove"}<span className="sr-only">: {title}</span>
          </Button>
        </form>
      </div>
      {removed && !removed.ok && <Msg r={removed} />}
      {restored?.ok && <Msg r={restored} />}
      {open && (
        <form action={change} className="grid gap-3 rounded-[12px] border border-line p-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="on" value={on} />
          <Field label="Name" htmlFor={`${uid}-t`}><TextInput id={`${uid}-t`} name="title" defaultValue={title} maxLength={200} required /></Field>
          <Field label="Date" htmlFor={`${uid}-d`}><TextInput id={`${uid}-d`} name="to" type="date" defaultValue={on} required /></Field>
          <Button type="submit" variant="primary" disabled={changing} className="max-sm:w-full">{changing ? "Saving..." : "Save"}</Button>
          {changed && <Msg r={changed} className="sm:col-span-3" />}
        </form>
      )}
    </div>
  );
}
