"use client";
import { useActionState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { CAP_LINE, CAP_LONG, CAP_NAME, CAP_WORD } from "../config/caps";
import { challengeAction, type ChallengeState } from "./challenge-actions";

// Forms for challenges, streaks and badges (W42).
function Form({ what, hidden, children, className }: { what: string; hidden?: Record<string, string>; children: (p: boolean) => ReactNode; className?: string }) {
  const [s, run, pending] = useActionState<ChallengeState, FormData>(challengeAction, {});
  return (
    <form action={run} className={className ?? "flex flex-wrap items-center gap-2"}>
      <input type="hidden" name="do" value={what} />
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children(pending)}
      {s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full text-[14.5px]">{s.done}</p> : null}
    </form>
  );
}
export function Tap({ what, hidden, label, primary }: { what: string; hidden?: Record<string, string>; label: string; primary?: boolean }) {
  return <Form what={what} hidden={hidden}>{(p) => <button type="submit" disabled={p} className={buttonClass(primary ? "primary" : "secondary", "md")}>{label}</button>}</Form>;
}
export function LogForm({ challenge }: { challenge: string }) {
  return (
    <Form what="log" hidden={{ challenge }}>
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Day<input type="date" name="day" className="input min-h-12" /></label>
        <label className="grid grow gap-1 font-semibold">Note (optional)<input name="note" maxLength={CAP_LINE} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("primary", "md", "self-end")}>Log a day</button>
      </>)}
    </Form>
  );
}
export function NewChallengeForm() {
  return (
    <Form what="new" className="grid gap-2 rounded-[14px] border border-line p-3">
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Name<input name="title" required maxLength={CAP_NAME} className="input min-h-12" placeholder="Ride 20 days this month" /></label>
        <label className="grid gap-1 font-semibold">About<textarea name="about" maxLength={CAP_LONG} rows={2} className="input" /></label>
        <label className="grid gap-1 font-semibold">Counts
          <select name="kind" className="input min-h-12"><option value="days">Days members log</option><option value="posts">Posts</option><option value="checkins">Check-ins</option></select></label>
        <label className="grid gap-1 font-semibold">Goal<input name="goal" required inputMode="numeric" className="input min-h-12" /></label>
        <div className="flex flex-wrap gap-2">
          <label className="grid gap-1 font-semibold">Starts<input type="date" name="starts_on" required className="input min-h-12" /></label>
          <label className="grid gap-1 font-semibold">Ends<input type="date" name="ends_on" required className="input min-h-12" /></label>
        </div>
        <label className="grid gap-1 font-semibold">Badge name<input name="badge" maxLength={CAP_WORD} className="input min-h-12" /></label>
        <label className="grid gap-1 font-semibold">Sponsor (optional)<input name="sponsor" maxLength={CAP_NAME} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("primary", "md", "justify-self-start")}>Add challenge</button>
      </>)}
    </Form>
  );
}
