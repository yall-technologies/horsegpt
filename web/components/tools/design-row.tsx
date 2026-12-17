"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { deleteDesignAction, renameDesignAction } from "@/app/(app)/tools/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { useToolAction } from "./use-tool-action";

// One saved design: open it, rename it in place, or delete it.
export function DesignRow({ d }: { d: { id: string; title: string; items: number; updatedAt: string } }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [result, action, pending] = useToolAction(renameDesignAction, () => setEditing(false));
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="grid min-w-0">
          <Link href={`/tools/arena/${d.id}`} className="inline-flex min-h-11 items-center font-bold">{d.title}</Link>
          <span className="text-[15px] text-muted">{d.items} {d.items === 1 ? "item" : "items"} · saved {new Date(d.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
        </span>
        <span className="flex flex-wrap gap-2">
          <Button size="sm" icon="pencil" onClick={() => setEditing(!editing)} aria-expanded={editing}>Rename<span className="sr-only"> {d.title}</span></Button>
          <form action={deleteDesignAction}><input type="hidden" name="id" value={d.id} />
            <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-error hover:bg-error-soft" />
          </form>
        </span>
      </div>
      {editing && (
        <form action={action} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={d.id} />
          <div className="field min-w-0 flex-1"><label htmlFor={`${id}-n`}>New name</label><TextInput id={`${id}-n`} name="title" defaultValue={d.title} maxLength={120} required /></div>
          <Button type="submit" variant="primary" size="sm" disabled={pending}>Save name</Button>
        </form>
      )}
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </li>
  );
}
