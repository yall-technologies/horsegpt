"use client";
import { useActionState, useId } from "react";
import { Badge, Button } from "@core/ui";
import { useReasonMin } from "@features/admin-support";
import { switchSource } from "../actions/switch-source";
import type { SourceRow } from "../domain/source-row";

/** One outside source with its switch. The reason goes in the audit log. */
export function SourceSwitch({ row }: { row: SourceRow }) {
  const [s, run, pending] = useActionState(switchSource, {});
  const min = useReasonMin();
  const id = useId();
  return (
    <li className="rounded-[12px] border border-line bg-card">
      <details>
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
          <span className="min-w-0 flex-1 basis-48 font-semibold">{row.name}</span>
          <span className="min-w-0 break-all text-[14px] text-muted">{row.match_hosts[0] ?? ""}</span>
          <Badge tone={row.killed ? "danger" : "ok"}>{row.killed ? "Off" : "On"}</Badge>
        </summary>
        <form action={run} className="grid gap-2 border-t border-line p-4">
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="off" value={String(!row.killed)} />
          <p className="text-[15px] text-muted">{row.killed ? "Members see none of its records. Nothing was deleted." : "Switching it off hides its records from every screen and the chat. Nothing is deleted."}</p>
          <div className="field">
            <label htmlFor={`${id}-why`}>Why? This goes in the audit log.</label>
            <input id={`${id}-why`} name="reason" className="input" required minLength={min} maxLength={500} />
          </div>
          <div><Button type="submit" variant={row.killed ? "secondary" : "danger"} disabled={pending}>{pending ? "Saving…" : row.killed ? "Switch on" : "Switch off"}<span className="sr-only"> {row.name}</span></Button></div>
          {s.error && <p role="alert" className="error-box">{s.error}</p>}
          {s.done && <p role="status" className="font-semibold text-ok">{s.done}</p>}
        </form>
      </details>
    </li>
  );
}
