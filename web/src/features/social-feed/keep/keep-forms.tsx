"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { CAP_LONG, CAP_WORD, MINUTE_S } from "../config/caps";
import { keepAction, newCollectionAction, tickAction, type KeepState } from "./keep-actions";

// Forms for notes, saves, collections, bells, breaks and quiet hours (W43).
function Said({ s }: { s: KeepState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full text-[14.5px]">{s.done}</p> : null;
}
export function KeepForm({ what, hidden, children, className }: { what: string; hidden?: Record<string, string>; children: (p: boolean) => ReactNode; className?: string }) {
  const [s, run, pending] = useActionState<KeepState, FormData>(keepAction, {});
  return (
    <form action={run} className={className ?? "flex flex-wrap items-center gap-2"}>
      <input type="hidden" name="do" value={what} />
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children(pending)}
      <Said s={s} />
    </form>
  );
}
export function KeepTap({ what, hidden, label, pressed }: { what: string; hidden?: Record<string, string>; label: string; pressed?: boolean }) {
  return <KeepForm what={what} hidden={hidden}>{(p) => <button type="submit" disabled={p} aria-pressed={pressed} className={buttonClass(pressed ? "secondary" : "ghost", "sm", "rounded-full")}>{label}</button>}</KeepForm>;
}
export function NoteForm({ post }: { post: string }) {
  return (
    <KeepForm what="note" hidden={{ post }} className="grid gap-2">
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Add context<textarea name="body" required maxLength={CAP_LONG} rows={3} className="input" placeholder="What readers should know, in plain words" /></label>
        <label className="grid gap-1 font-semibold">Source link (optional)<input name="source_url" type="url" maxLength={CAP_LONG} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md", "justify-self-start")}>Add note</button>
      </>)}
    </KeepForm>
  );
}
export function CollectForm({ post, collections }: { post: string; collections: { id: string; name: string }[] }) {
  return (
    <KeepForm what="collect" hidden={{ post }}>
      {(p) => (<>
        <select name="collection" aria-label="Collection" className="input min-h-12"><option value="">New collection…</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input name="name" maxLength={CAP_WORD} placeholder="New collection name" aria-label="New collection name" className="input min-h-12" />
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Add</button>
      </>)}
    </KeepForm>
  );
}
export function NewCollectionForm() {
  const [s, run, pending] = useActionState<KeepState, FormData>(newCollectionAction, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input name="name" required maxLength={CAP_WORD} placeholder="Collection name" aria-label="Collection name" className="input min-h-12 grow" />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>New collection</button>
      <Said s={s} />
    </form>
  );
}
export function BreakForm({ after, daily }: { after: number | null; daily: number | null }) {
  return (
    <KeepForm what="breaks" className="grid gap-2">
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Remind me to take a break after (minutes, empty for off)<input name="break_after" inputMode="numeric" defaultValue={after ?? ""} className="input min-h-12" /></label>
        <label className="grid gap-1 font-semibold">Daily reminder after (minutes, empty for off)<input name="daily" inputMode="numeric" defaultValue={daily ?? ""} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md", "justify-self-start")}>Save</button>
      </>)}
    </KeepForm>
  );
}
export function QuietForm({ starts, ends, on }: { starts: string; ends: string; on: boolean }) {
  const tz = useBrowserValue(() => Intl.DateTimeFormat().resolvedOptions().timeZone, "");
  return (
    <KeepForm what="quiet" hidden={{ time_zone: tz }} className="grid gap-2">
      {(p) => (<>
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1 font-semibold">From<input type="time" name="starts" required defaultValue={starts} className="input min-h-12" /></label>
          <label className="grid gap-1 font-semibold">To<input type="time" name="ends" required defaultValue={ends} className="input min-h-12" /></label>
        </div>
        <button type="submit" disabled={p || !tz} className={buttonClass("secondary", "md", "justify-self-start")}>{on ? "Update quiet hours" : "Turn on quiet hours"}</button>
      </>)}
    </KeepForm>
  );
}
// Counts app minutes while the page is open and in view; shows the member's own break reminder.
export function TimeTicker({ breakAfter }: { breakAfter: number | null }) {
  const [used, setUsed] = useState<number | null>(null);
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") void tickAction().then(setUsed); };
    go();
    const t = window.setInterval(go, MINUTE_S * MS_S);
    return () => window.clearInterval(t);
  }, []);
  return breakAfter && used !== null && used >= breakAfter ? <p role="status" className="notice">You&rsquo;ve been here {used} minutes today. Time for a break?</p> : null;
}
const MS_S = 1000;
