import { resendNoticeAction } from "../services/resend-notice-action";
import { StudioReasonForm } from "./studio-reason-form";

type Notice = { event_id: string; kind: string; problem: string | null; tries: number; sent_at: string };

/** Stripe told us about a payment and we couldn't finish the work. Each one can be run again. */
export function FailedNotices({ rows, canResend }: { rows: Notice[]; canResend: boolean }) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-6 grid gap-3">
      <h2>Payment notices that failed</h2>
      {rows.map((r) => (
        <div key={r.event_id} className="rounded-[12px] border border-line p-4">
          <p className="break-words font-semibold">{r.kind}, sent {r.sent_at.slice(0, "2026-01-01".length)}</p>
          <p className="break-words text-[15px] text-muted">{r.problem ?? "No reason was saved"} · tries {r.tries} · {r.event_id}</p>
          {canResend && <StudioReasonForm action={resendNoticeAction} hidden={{ id: r.event_id, kind: r.kind }} submit="Run again" />}
        </div>
      ))}
    </section>
  );
}
