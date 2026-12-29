"use client";
import { useActionState } from "react";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { saveEventAction } from "../actions/save-event";

/** The bookmark on an event. Filled and worded, so it never depends on color alone. */
export function SaveButton({ eventId, slug, name, saved, wide }: { eventId: string; slug: string; name: string; saved: boolean; wide?: boolean }) {
  const [result, run, busy] = useActionState(saveEventAction, null);
  return (
    <form action={run} className="relative z-10">
      <input type="hidden" name="event" value={eventId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="on" value={saved ? "0" : "1"} />
      <button type="submit" disabled={busy} aria-busy={busy} aria-pressed={saved}
        className={cx("inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-[12px] border px-3 font-semibold", saved ? "border-teal bg-teal text-white" : "border-line bg-card text-teal-dark hover:bg-soft")}>
        <Icon name={saved ? "check" : "bookmark"} />{wide && <span aria-hidden="true">{saved ? "Saved" : "Save"}</span>}
        <span className="sr-only">{saved ? "Saved" : "Save"}: {name}</span>
      </button>
      {result && !result.ok && <p role="alert" className="absolute right-0 mt-1 w-56 rounded-[10px] border border-error-line bg-error-soft p-2 text-[14px]">{result.message}</p>}
    </form>
  );
}
