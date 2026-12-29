"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cancelAgent } from "../actions/cancel-agent";
import { confirmAgent } from "../actions/confirm-agent";
import { readAgent } from "../actions/read-agent";
import { undoAgent } from "../actions/undo-agent";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";

type Row = NonNullable<Awaited<ReturnType<typeof readAgent>>>;
const STATUS: Record<Row["status"], string> = {
  pending: "Waiting for you", done: "Done", undone: "Undone", cancelled: "Cancelled", failed: "Didn't go through",
};

/** A "do it for me" card: what the AI did (with Undo) or wants to do (Confirm / Cancel). */
export function AgentCard({ id, label, initial }: { id: string; label: string; initial?: Row | null }) {
  const [row, setRow] = useState<Row | null>(initial ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  useEffect(() => {
    if (initial) return;
    let live = true;
    readAgent(id).then((r) => { if (live) setRow(r); }).catch(() => {});
    return () => { live = false; };
  }, [id, initial]);
  const act = (fn: (id: string) => Promise<{ ok: boolean; message: string }>) => start(async () => {
    const o = await fn(id).catch(() => ({ ok: false, message: "That didn't go through. Check your signal and try again." }));
    setNote(o.message);
    setRow(await readAgent(id).catch(() => row));
    // Undo / Confirm / Cancel changed the member's data: reload the page behind the card so it shows the change.
    router.refresh();
  });
  const status = row?.status ?? null;
  const tapped = status === "pending" && Boolean(row?.decided_at);
  const link = typeof row?.result?.link === "string" ? row.result.link : null;
  return (
    <div data-testid="agent-card" data-status={status ?? "loading"}
      className={cx("w-full rounded-[14px] border p-3.5", status === "pending" ? "border-ink/40 bg-soft" : "border-line bg-white")}>
      <div className="flex items-start gap-2.5">
        <Icon name={status === "done" ? "check" : status === "pending" ? "alert" : status === "failed" ? "alert" : "clock"} size={20} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{row?.summary ?? label}</p>
          <p className="text-[13px] text-muted">
            {tapped ? "Being worked on. Give it a minute, then check again." : status ? STATUS[status] : "Loading…"}
            {status === "pending" && !tapped && ". Nothing happens until you tap Confirm."}
            {status === "failed" && row?.error ? `: ${row.error}` : ""}
          </p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {/* On a tapped card this never saves again: it says how the first tap went. */}
        {tapped && <Button size="sm" icon="retry" disabled={busy} onClick={() => act(confirmAgent)}>Check again</Button>}
        {status === "pending" && !tapped && <>
          <Button variant="primary" size="sm" icon="check" disabled={busy} onClick={() => act(confirmAgent)}>Confirm</Button>
          <Button size="sm" icon="close" disabled={busy} onClick={() => act(cancelAgent)}>Cancel</Button>
        </>}
        {status === "done" && (
          <Button size="sm" icon="retry" disabled={busy} onClick={() => act(undoAgent)}>Undo</Button>
        )}
        {link && status === "done" && <Link href={link} className="inline-flex min-h-11 items-center gap-1 px-2 text-[15px] underline">Open<Icon name="chevronRight" size={16} /></Link>}
      </div>
      <p className="sr-only" aria-live="polite">{note ?? ""}</p>
      {note && note !== row?.summary && <p className="mt-1.5 text-[13px] text-muted">{note}</p>}
    </div>
  );
}
