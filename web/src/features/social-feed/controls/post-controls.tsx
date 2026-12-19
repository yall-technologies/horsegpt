"use client";
import { useActionState } from "react";
import { controlAction, type ControlState } from "./control-actions";

// The "More" menu on someone else's post: not interested, snooze them, restrict them (W33).
const ROW = "flex min-h-12 w-full items-center rounded-[12px] px-3 text-left font-semibold hover:bg-side";

export function PostControls({ postId, authorId, name }: { postId: string; authorId: string; name: string }) {
  const [s, run, pending] = useActionState<ControlState, FormData>(controlAction, {});
  const item = (what: string, target: string, label: string) => (
    <form action={run}>
      <input type="hidden" name="do" value={what} /><input type="hidden" name="target" value={target} />
      <button type="submit" disabled={pending} className={ROW}>{label}</button>
    </form>
  );
  return (
    <details className="relative">
      <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-full px-3 font-semibold hover:bg-side">More</summary>
      <div className="grid gap-0.5 rounded-[14px] border border-line bg-card p-1">
        {s.done ? <p role="status" className="px-3 py-2 text-[15px]">{s.done}</p> : <>
          {item("not_interested", postId, "Not interested in this post")}
          {item("snooze", authorId, `Snooze ${name}`)}
          {item("restrict", authorId, `Restrict ${name}`)}
        </>}
        {s.error && <p role="alert" className="px-3 py-2 text-[14.5px] text-error">{s.error}</p>}
      </div>
    </details>
  );
}
