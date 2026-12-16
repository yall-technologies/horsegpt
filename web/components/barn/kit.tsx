"use client";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/app/(app)/barn/actions";
import { Button } from "@/components/ui";
import { Dialog, Note } from "@/components/riding/dialog";

// Shared bits for the barn care screens: an add/change dialog with a form, save and a two-tap delete.
export type Act = ActionResult | null;
export { Note, Dialog };

export function FormDialog({ open, onClose, title, action, onDone, children, submitLabel, deleteLabel, onDelete, wide }: {
  open: boolean; onClose: () => void; title: string;
  action: (prev: Act, f: FormData) => Promise<ActionResult>;
  onDone: (r: ActionResult) => void; children: ReactNode; submitLabel: string;
  deleteLabel?: string; onDelete?: () => Promise<ActionResult>; wide?: boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} wide={wide}>
      <Inner action={action} onDone={onDone} submitLabel={submitLabel} deleteLabel={deleteLabel} onDelete={onDelete}>{children}</Inner>
    </Dialog>
  );
}

function Inner({ action, onDone, children, submitLabel, deleteLabel, onDelete }: {
  action: (prev: Act, f: FormData) => Promise<ActionResult>; onDone: (r: ActionResult) => void; children: ReactNode; submitLabel: string;
  deleteLabel?: string; onDelete?: () => Promise<ActionResult>;
}) {
  const [r, run, pending] = useActionState(action, null);
  const [armed, setArmed] = useState(false);
  const [deleting, startDel] = useTransition();
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { if (r?.ok) done.current(r); }, [r]);
  return (
    <form action={run} className="grid gap-4">
      {children}
      {r && !r.ok && <Note r={r} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending} className="max-md:w-full">{pending ? "Saving..." : submitLabel}</Button>
        {onDelete && (
          <Button variant="danger" icon="trash" disabled={deleting} className="max-md:w-full"
            onClick={() => { if (!armed) { setArmed(true); return; } startDel(async () => done.current(await onDelete())); }}>
            {armed ? "Tap again to delete" : deleteLabel ?? "Delete"}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Run an action from a button, show its words. */
export function useDo(setNote: (r: ActionResult) => void) {
  const [pending, start] = useTransition();
  return [pending, (fn: () => Promise<ActionResult>) => start(async () => setNote(await fn()))] as const;
}
