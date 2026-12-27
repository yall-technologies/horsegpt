"use client";
import { useActionState, type ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { gotItem } from "../actions/got-item";

/** One thing on a list: tap it to tick it off, tap again to put it back. */
export function TickItem({ id, got, body, children }: { id: string; got: boolean; body: string; children?: ReactNode }) {
  const [result, run, busy] = useActionState(gotItem, null);
  return (
    <form action={run} className="min-w-0 flex-1">
      <input type="hidden" name="id" value={id} />
      {!got && <input type="hidden" name="got" value="1" />}
      <button type="submit" role="checkbox" aria-checked={got} disabled={busy} className="flex min-h-12 w-full items-center gap-3 text-left">
        <span aria-hidden className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-[6px] border-2 border-line-strong font-bold", got && "border-ok-line bg-ok-soft text-ok")}>{got && "✓"}</span>
        <span className="min-w-0"><span className={cx("long-text", got && "line-through")}>{body}</span>{children && <span className="block text-[15px] text-muted">{children}</span>}</span>
      </button>
      {result && !result.ok && <p role="alert" className="font-semibold text-error">{result.message}</p>}
    </form>
  );
}
