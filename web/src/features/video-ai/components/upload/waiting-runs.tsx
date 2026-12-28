"use client";
import Link from "next/link";
import { Button } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ErrorState } from "@core/ui/error-state";
import { longDate } from "@/lib/care-dates";
import { useQueue } from "./use-queue";

const PERCENT = 100;
const DAY_CHARS = 10;

/** Runs saved on this phone because there was no signal. */
export function WaitingRuns({ userId }: { userId: string }) {
  const { items, failed, sending, note, sentIds, reload, send, remove } = useQueue(userId);
  if (failed) return <ErrorState title="The runs waiting on this phone couldn't be read." body="Check that this browser is allowed to store files." onRetry={() => void reload()} />;
  if (!items) return <p role="status" className="text-[15px] text-muted">Looking for runs waiting to send…</p>;
  return (
    <section aria-label="Waiting to send" className="grid gap-3">
      <div aria-live="polite" className="grid gap-1">
        {note && <p className="text-[15px]">{note}</p>}
        {sentIds.map((id) => <p key={id} className="text-[15px]">A waiting run was sent. <Link href={`/video/${id}`}>See the run</Link></p>)}
      </div>
      {items.length === 0 ? (
        <p className="text-[15px] text-muted">No runs are waiting to send. A run you save with no signal waits here.</p>
      ) : (
        <>
          <h2 className="text-[19px]">Waiting to send</h2>
          <ul className="grid gap-3">
            {items.map((w) => {
              const mine = sending?.ref === w.ref;
              return (
                <li key={w.ref} className="grid gap-2 rounded-[12px] border border-line bg-card p-3">
                  <p className="font-semibold">Run of {longDate(w.facts.run_on ?? new Date(w.added).toISOString().slice(0, DAY_CHARS))}{w.facts.arena ? `, ${w.facts.arena}` : ""}</p>
                  {w.old && <p className="text-[15px]">This has waited more than {w.keepHours} hours. Send it now, or remove it.</p>}
                  {w.problem && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{w.problem}</p>}
                  {mine && <progress className="w-full" max={1} value={sending.part} aria-label="Sending the video" />}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" disabled={sending !== null} onClick={() => void send({ ...w, problem: undefined })}>{mine ? `Sending… ${Math.round(sending.part * PERCENT)}%` : "Send now"}</Button>
                    <form onSubmit={(e) => { e.preventDefault(); void remove(w.ref); }}>
                      <ConfirmButton label="Remove" confirmLabel="Tap again to remove it and its video" className="btn btn-danger min-h-12" disabled={mine} />
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
