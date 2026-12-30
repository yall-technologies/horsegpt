"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { saveQuickLogAction, undoQuickLogAction } from "@/app/(app)/log/actions";
import { Badge, Button, Icon } from "@core/ui";
import type { Card } from "@/lib/quick-log";
import { SaidLines } from "@/components/care/said-lines";
import type { SavedDraft } from "@/lib/data/quick-log";

/** The one confirm card: exactly what will be saved, Save and Edit. After Save, a toast with Undo. */
export function ConfirmCard({ q, horseId, card, notes }: { q: string; horseId: string | null; card: Card; notes: string[] }) {
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<Extract<SavedDraft, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undone, setUndone] = useState<string | null>(null);
  const save = () => start(async () => {
    setError(null);
    const r = await saveQuickLogAction(q, horseId);
    if (r.ok) setSaved(r); else setError(r.error);
  });
  const undo = () => start(async () => {
    if (!saved) return;
    const r = await undoQuickLogAction(saved.undo);
    if (r.ok) { setSaved(null); setUndone(r.message); } else setError(r.message);
  });
  const edit = () => { const el = document.getElementById("quick-log-input") as HTMLInputElement | null; el?.focus(); el?.select(); };
  if (undone) return <div role="status" className="rounded-[16px] border border-line bg-card p-4"><p className="font-semibold">{undone}</p><p className="text-muted">Type another above.</p></div>;
  return (
    <>
      <section aria-label="Confirm" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 className="text-[20px]">{card.heading}</h2>
        <dl className="grid gap-2">
          {card.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[7.5rem_1fr] gap-3 border-b border-line pb-2 last:border-b-0 last:pb-0"><dt className="text-muted">{l.label}</dt><dd className="font-semibold long-text">{l.value}</dd></div>
          ))}
        </dl>
        {card.flags.map((f, i) => (
          <p key={i} role="alert" className={`flex items-start gap-2 rounded-[12px] border p-3 ${f.level === "call" ? "border-error-line bg-error-soft" : "border-line bg-soft"}`}>
            <Icon name="alert" className={f.level === "call" ? "mt-0.5 text-error" : "mt-0.5 text-gold-ink"} /><span>{f.text}</span>
          </p>
        ))}
        {notes.map((n, i) => <p key={i} className="text-[15px] text-muted">{n}</p>)}
        {error && <p role="alert" className="font-semibold text-error">{error}</p>}
        {saved ? (
          <div className="grid gap-2">
            <p className="flex items-center gap-2 font-semibold"><Badge tone={saved.warn ? "danger" : "ok"}><Icon name={saved.warn ? "alert" : "check"} size={14} />Saved</Badge>{saved.lines?.[0] ?? saved.message}</p>
            {saved.shareUrl && <p className="text-[15px]">Link: <input readOnly aria-label="Share link" value={saved.shareUrl} onFocus={(e) => e.currentTarget.select()} className="w-full min-h-12 rounded-[10px] border border-line px-3" /></p>}
            {saved.link && <Link href={saved.link.href}>{saved.link.label}</Link>}
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={save} disabled={pending} className="flex-1 md:flex-none">{pending ? "Saving…" : card.saveLabel}</Button>
            <Button onClick={edit} disabled={pending}>Edit</Button>
          </div>
        )}
      </section>
      {saved && (
        <div role="status" aria-live="polite" className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-white shadow-lg md:bottom-6">
          <span className="min-w-0 flex-1"><SaidLines said={saved} /></span>
          <button type="button" onClick={undo} disabled={pending} className="min-h-12 rounded-[10px] px-3 font-bold text-white underline">Undo</button>
        </div>
      )}
    </>
  );
}
