"use client";
import { useState, useTransition } from "react";
import { revokeShareAction, shareReportAction, type ShareResult } from "@/app/(app)/care/[horseId]/report/actions";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";

export type LiveShare = { path: string; expires: string; url: string };

// Make a link for a vet, show office or buyer that works without an account and stops on its own.
export function ShareReport({ horseId, query, live, on }: { horseId: string; query: string; live: LiveShare[]; on: boolean }) {
  const [days, setDays] = useState(7);
  const [r, setR] = useState<ShareResult>(null);
  const [pending, start] = useTransition();
  if (!on) return <p className="text-muted">Share links aren&apos;t switched on yet. You can still print the report or download it.</p>;
  const run = (f: () => Promise<ShareResult>) => start(async () => { try { setR(await f()); } catch { setR({ ok: false, message: "No signal. Nothing changed." }); } });
  return (
    <div className="grid gap-3">
      <p className="text-muted">Makes a copy of the sections shown now. Anyone with the link can read it until it runs out, so share it only with people you trust. It never shows your other horses or your account.</p>
      <fieldset className="flex flex-wrap items-center gap-2"><legend className="sr-only">How long the link works</legend>
        {[1, 7, 30].map((d) => (
          <label key={d} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-4 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="radio" name="days" checked={days === d} onChange={() => setDays(d)} className="h-5 w-5 accent-[#0B6E66]" />{d === 1 ? "1 day" : `${d} days`}</label>))}
        <Button variant="primary" disabled={pending} onClick={() => run(() => shareReportAction(horseId, query, days))}>{pending ? "Working..." : "Make a link"}</Button>
      </fieldset>
      <Note r={r} />
      {r?.url && <div className="grid gap-2"><label htmlFor="share-url" className="font-semibold">Your link</label>
        <input id="share-url" readOnly value={r.url} onFocus={(e) => e.currentTarget.select()} className="input min-h-14 text-[16px]" />
        <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(r.url!).then(() => setR({ ...r, message: "Copied. Paste it into a text or email." }), () => setR({ ...r, message: "Select the link and copy it." })); }}>Copy the link</Button></div>}
      {live.length > 0 && (
        <div><h3 className="mb-1 text-[17px]">Links that are on now</h3>
          <ul className="grid gap-2">{live.map((l) => (
            <li key={l.path} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line px-3 py-2"><span className="flex-1">Works until {l.expires}</span>
              <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => revokeShareAction(l.path, horseId))}>Take it back</Button></li>))}</ul>
          <p className="mt-1 text-[14.5px] text-muted">These are all your report links, for any horse. A link can only be copied when you make it: to get one again, make a new one.</p></div>
      )}
    </div>
  );
}
