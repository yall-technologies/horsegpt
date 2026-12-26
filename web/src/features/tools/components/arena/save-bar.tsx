"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ButtonLink } from "@core/ui";
import { Note } from "@/components/riding/dialog";
import { deleteLayoutAction } from "../../actions/delete-layout";
import type { LayoutSaving } from "./use-layout-saving";

export function SaveBar({ id, saving }: { id: string; saving: LayoutSaving }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [overArmed, setOverArmed] = useState(false);
  const [deleting, start] = useTransition();
  const { note, setNote, dirty, busy, save, forget } = saving;
  return (
    <div className="sticky bottom-0 z-10 grid gap-2 border-t border-line bg-main py-3 md:static md:border-0 md:bg-transparent md:py-0">
      <Note r={note} />
      {note?.changed && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => { forget(); window.location.reload(); }}>Open the newer copy</Button>
          <Button size="sm" variant="danger" onClick={() => { if (!overArmed) return setOverArmed(true); setOverArmed(false); save(true); }}>
            {overArmed ? "Tap again to save over it" : "Save mine over it"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon="check" onClick={() => save()} disabled={busy} className="max-md:flex-1">{busy ? "Saving..." : dirty ? "Save" : "Saved"}</Button>
        <ButtonLink href={`/arena/${id}/print`} icon="file" className="max-md:flex-1" onClick={(e) => { if (dirty) { e.preventDefault(); setNote({ ok: false, message: "Save first, then print." }); } }}>Print</ButtonLink>
        <Button variant="danger" icon="trash" disabled={deleting} onBlur={() => setArmed(false)} onClick={() => {
          if (!armed) return setArmed(true);
          start(async () => { const r = await deleteLayoutAction(id); if (r.ok) { forget(); router.push("/arena"); } else setNote(r); });
        }}>{armed ? "Tap again to delete" : "Delete"}</Button>
      </div>
      {dirty && <p className="text-[14.5px] text-muted">Unsaved changes. Ctrl+S or Cmd+S also saves.</p>}
      <p><Link href="/arena" className="inline-flex min-h-11 items-center">All layouts</Link></p>
    </div>
  );
}
