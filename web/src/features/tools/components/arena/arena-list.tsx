"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { copyLayoutAction } from "../../actions/copy-layout";
import { createLayoutAction } from "../../actions/create-layout";
import { deleteLayoutAction } from "../../actions/delete-layout";
import { renameLayoutAction } from "../../actions/rename-layout";
import type { ActionResult } from "../../services/keep-layout";
import { TextInput } from "@/components/care/fields";
import { Button, EmptyState } from "@core/ui";
import type { SavedLayout } from "../../data/arena-layouts";
import { MOST, inCourse } from "../../domain/arena";
import { OFFLINE } from "../../domain/form";
import { TEMPLATES } from "../../domain/arena-templates";
import { ArenaSvg } from "./arena-svg";
import { Note } from "@/components/riding/dialog";

export function NewLayout({ full }: { full: boolean }) {
  const [r, action, pending] = useActionState(createLayoutAction, null);
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {TEMPLATES.map((t) => (
          <button key={t.value} type="submit" name="template" value={t.value} disabled={pending || full}
            className="grid min-h-14 content-start gap-0.5 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 text-left hover:bg-soft disabled:opacity-60">
            <span className="font-semibold">{t.label}</span><span className="text-[14.5px] text-muted">{t.hint}</span>
          </button>
        ))}
      </div>
      {pending && <p role="status">Making your arena...</p>}
      <Note r={r} />
    </form>
  );
}

export function LayoutList({ layouts, full }: { layouts: SavedLayout[]; full: boolean }) {
  const [busy, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // The list changes only once the server has the change, so a page closed too soon never shows something that wasn't saved.
  const send = (work: () => Promise<ActionResult>) => start(async () => {
    try { setNote(await work()); } catch { setNote({ ok: false, message: OFFLINE }); }
    setDeleting(null);
  });
  return (
    <>
      <Note r={note} className="mb-3" />
      {!layouts.length && <EmptyState icon="ruler" title="No layouts yet" body="Pick a template above. Drag barrels, jumps, poles and cones; the distances and strides update as you go." />}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {layouts.map((l) => {
          const items = l.elements.filter(inCourse).length;
          return (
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
                  send(() => renameLayoutAction(l.id, name));
                }}>
                  <label className="sr-only" htmlFor={`rn-${l.id}`}>New name</label>
                  <TextInput id={`rn-${l.id}`} name="name" defaultValue={l.name} maxLength={MOST.name} autoFocus className="min-w-0 flex-1" />
                  <Button type="submit" size="sm" variant="primary">Save</Button>
                </form>
              ) : (
                <h2 className="text-[17px] long-text"><Link href={`/arena/${l.id}`} className="text-ink">{l.name}</Link></h2>
              )}
              <p className="text-[14.5px] text-muted"><span>{`${l.width} × ${l.length} ${l.unit}`}</span> · {items} <span>{items === 1 ? "item" : "items"}</span></p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" icon="pencil" aria-label={`Rename ${l.name}`} disabled={busy} onClick={() => setRenaming(l.id)}>Rename</Button>
                <Button size="sm" variant="ghost" icon="plus" aria-label={`Copy ${l.name}`} disabled={busy || full}
                  onClick={() => send(() => copyLayoutAction(l.id))}>Copy</Button>
                <Button size="sm" variant="ghost" icon="trash" disabled={busy} aria-label={armed === l.id ? `Tap again to delete ${l.name}` : `Delete ${l.name}`}
                  onClick={() => { if (armed !== l.id) return setArmed(l.id); setArmed(null); setDeleting(l.id); send(() => deleteLayoutAction(l.id)); }}>
                  {busy && deleting === l.id ? "Deleting…" : armed === l.id ? "Tap again to delete" : "Delete"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
