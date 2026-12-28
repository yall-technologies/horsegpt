"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import type { RunNote } from "../../domain/run-notes";
import { NoteCard } from "./note-card";

const FAILED = "The AI couldn't be reached. Check your signal and try again.";

/** AI notes on the run's measured numbers. No pictures are sent. */
export function AiNotes({ logId, notes, failed }: { logId: string; notes: RunNote[]; failed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function ask() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/vision/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ log: logId, task: "notes", pictures: [] }) });
      if (!res.ok) { const body = (await res.json().catch(() => null)) as { error?: string } | null; setError(body?.error ?? FAILED); }
      else router.refresh();
    } catch { setError(FAILED); }
    setBusy(false);
  }
  const saved = notes.flatMap((n) => (n.kind === "notes" ? [n] : []));
  return (
    <div className="grid gap-3">
      <h3 className="text-[17px]">AI notes</h3>
      <p className="text-[14px] text-muted">AI can be wrong. It is not a vet or a coach.</p>
      <div><Button variant="primary" disabled={busy} onClick={() => void ask()}>{busy ? "Reading the numbers…" : "Get AI notes on this run"}</Button></div>
      <p role="status" aria-live="polite" className="sr-only">{busy ? "The AI is reading the numbers of this run." : ""}</p>
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
      {failed && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">Saved notes didn’t load. Reload the page to try again.</p>}
      {!failed && !saved.length && <p className="text-muted">No notes on this run yet.</p>}
      {saved.map((n) => <NoteCard key={n.id} answer={n.answer} at={n.created_at} />)}
    </div>
  );
}
