"use client";
import { useActionState } from "react";
import { ActionForm, type ActionResult } from "@/components/community/action-form";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";

type Act = (prev: ActionResult, f: FormData) => Promise<ActionResult>;

// "Looks right" / "Looks wrong" with counts. Pressing your own vote again takes it back.
export function VoteButtons({ fact, back, up, down, mine, action }: { fact: string; back: string; up: number; down: number; mine: number | null; action: Act }) {
  const [result, run, pending] = useActionState(action, null);
  const btn = (v: 1 | -1, label: string, n: number) => (
    <Button type="submit" name="vote" value={String(mine === v ? 0 : v)} size="sm" disabled={pending} aria-pressed={mine === v}
      className={cx("min-h-11", mine === v && "border-ink")}>
      {label} <span className="num text-muted">{n}</span>
    </Button>
  );
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="fact" value={fact} />
      <input type="hidden" name="back" value={back} />
      {btn(1, "Looks right", up)}
      {btn(-1, "Looks wrong", down)}
      {result && <span role="status" aria-live="polite" className={cx("text-[14px]", result.ok ? "text-muted" : "font-semibold text-error")}>{result.message}</span>}
    </form>
  );
}

// "Suggest a correction": new value (optional), why, proof link. Opens in place.
export function CorrectForm({ fact, back, current, action }: { fact: string; back: string; current: string; action: Act }) {
  return (
    <details className="group rounded-[12px] border border-line bg-cream/40 px-3 py-2">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Suggest a correction</summary>
      <ActionForm action={action} submit="Send for review" hidden={{ fact, back }} className="mt-2">
        <label className="grid gap-1">
          <span className="font-semibold">What it should say <span className="font-normal text-muted">(optional)</span></span>
          <input name="value" maxLength={1000} placeholder={current} className="min-h-12 rounded-[10px] border border-line bg-card px-3" />
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">Why it&apos;s wrong</span>
          <textarea name="reason" required minLength={3} maxLength={1000} rows={3} className="rounded-[10px] border border-line bg-card px-3 py-2" />
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">Proof link <span className="font-normal text-muted">(results page, registry, papers)</span></span>
          <input name="proof" type="url" inputMode="url" maxLength={1000} placeholder="https://" className="min-h-12 rounded-[10px] border border-line bg-card px-3" />
        </label>
        <p className="text-[14px] text-muted">A reviewer checks it. A higher-level source always wins over votes, and nothing is deleted: the old value stays in the history.</p>
      </ActionForm>
    </details>
  );
}
