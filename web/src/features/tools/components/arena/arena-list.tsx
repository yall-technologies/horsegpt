"use client";
import Link from "next/link";
import { useActionState, useOptimistic, useState, useTransition } from "react";
import { createLayoutAction, deleteLayoutAction, renameLayoutAction, type ActionResult } from "../../actions/arena-actions";
import { TextInput } from "@/components/care/fields";
import { Button, EmptyState } from "@core/ui";
import type { SavedLayout } from "../../data/arena-layouts";
import { ArenaSvg } from "./arena-svg";
import { Note } from "@/components/riding/dialog";

const TEMPLATES = [
  { value: "barrels", label: "Cloverleaf barrels", hint: "Standard pattern, distances you can change" },
  { value: "jumps", label: "Jump course", hint: "8 fences with related lines" },
  { value: "blank", label: "Blank arena", hint: "Add your own barrels, poles, cones and jumps" },
];

export function NewLayout() {
  const [r, action, pending] = useActionState(createLayoutAction, null);
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {TEMPLATES.map((t) => (
          <button key={t.value} type="submit" name="template" value={t.value} disabled={pending}
            className="grid min-h-14 gap-0.5 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 text-left hover:bg-soft disabled:opacity-60">
            <span className="font-semibold">{t.label}</span><span className="text-[14.5px] text-muted">{t.hint}</span>
          </button>
        ))}
      </div>
      {pending && <p role="status">Making your arena...</p>}
      <Note r={r} />
    </form>
  );
}

type Change = { t: "del"; id: string } | { t: "rename"; id: string; name: string };

export function LayoutList({ layouts }: { layouts: SavedLayout[] }) {
  const [shown, change] = useOptimistic(layouts, (cur: SavedLayout[], c: Change) =>
    c.t === "del" ? cur.filter((l) => l.id !== c.id) : cur.map((l) => (l.id === c.id ? { ...l, name: c.name } : l)));
  const [, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  if (!shown.length) return <EmptyState icon="ruler" title="No layouts yet" body="Pick a template above. Drag barrels, jumps, poles and cones; the distances and strides update as you go." />;
  return (
    <>
      <Note r={note} className="mb-3" />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((l) => (
          <li key={l.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-3">
            <Link href={`/arena/${l.id}`} className="block rounded-[12px] border border-line bg-side p-2 no-underline" aria-hidden="true" tabIndex={-1}>
              <ArenaSvg layout={l} title={`${l.name}: drawing`} showLegs={false} className="mx-auto h-40 w-full" />
            </Link>
            {renaming === l.id ? (
              <form className="flex gap-2" onSubmit={(e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
                setRenaming(null);
                if (!name || name === l.name) return;
                start(async () => { change({ t: "rename", id: l.id, name }); setNote(await renameLayoutAction(l.id, name)); });
              }}>
                <label className="sr-only" htmlFor={`rn-${l.id}`}>New name</label>
                <TextInput id={`rn-${l.id}`} name="name" defaultValue={l.name} maxLength={80} autoFocus className="min-w-0 flex-1" />
                <Button type="submit" size="sm" variant="primary">Save</Button>
              </form>
            ) : (
              <h2 className="text-[17px] long-text"><Link href={`/arena/${l.id}`} className="text-ink">{l.name}</Link></h2>
            )}
            <p className="text-[14.5px] text-muted">{l.width} × {l.length} {l.unit} · {l.elements.length} {l.elements.length === 1 ? "item" : "items"}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" icon="pencil" onClick={() => setRenaming(l.id)}>Rename</Button>
              <Button size="sm" variant="ghost" icon="trash" aria-label={armed === l.id ? `Tap again to delete ${l.name}` : `Delete ${l.name}`}
                onClick={() => { if (armed !== l.id) return setArmed(l.id); setArmed(null); start(async () => { change({ t: "del", id: l.id }); setNote(await deleteLayoutAction(l.id)); }); }}>
                {armed === l.id ? "Tap again to delete" : "Delete"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
