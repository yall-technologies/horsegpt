"use client";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { CopyField } from "@/components/barn/copy-field";
import { Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { hoursWords } from "@/lib/number-list";
import { Button } from "@core/ui";
import { shareSheet, type Shared } from "../actions/share-sheet";

const USUAL = 168; // a week

/** When a horse goes to a clinic or another barn: a link to what it eats and how to look after it, for a set time. */
export function ShareSheet({ barn, horse, name, choices }: { barn: string; horse: string; name: string; choices: readonly number[] }) {
  const [hours, setHours] = useState<number>(choices.includes(USUAL) ? USUAL : choices.at(-1) ?? USUAL);
  const [r, setR] = useState<Shared | null>(null);
  const [busy, start] = useTransition();
  const id = useId();
  const go = () => start(async () => setR(await shareSheet(barn, horse, hours).catch(() => ({ ok: false, message: "No signal. Nothing was shared: try again." }))));
  return (
    <details className="rounded-[16px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Going to a clinic or another barn?</summary>
      <div className="grid gap-3 pb-4">
        <p className="text-muted">Make a link with what <span data-no-translate>{name}</span> eats and how to look after it. Anybody with the link can read it until it stops. It doesn&apos;t show health records, names or your barn&apos;s notes.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div><label htmlFor={id} className="mb-1 block font-semibold">Works for</label><Select id={id} value={hours} onChange={(e) => setHours(Number(e.target.value))}>{choices.map((h) => <option key={h} value={h}>{hoursWords(h)}</option>)}</Select></div>
          <Button variant="primary" icon="share" disabled={busy} onClick={go}>{busy ? "Making it..." : "Make the link"}</Button>
        </div>
        {r && <Note r={r} />}
        {r?.url && <CopyField value={r.url} label={`Link to ${name}'s sheet`} />}
        <Link href={`/care/${horse}/report`} className="flex min-h-12 items-center">See your links or take one back</Link>
      </div>
    </details>
  );
}
