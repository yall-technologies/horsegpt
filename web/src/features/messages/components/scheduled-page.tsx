import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { getTz } from "@core/config/tz";
import { REPEATS } from "../domain/repeat";
import { listScheduled } from "../services/list-scheduled";
import { listReminders } from "../services/list-reminders";
import { laterAction } from "../actions/later-action";

export const scheduledMetadata: Metadata = { title: "Scheduled messages" };
const when = (iso: string, timeZone: string) => new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone });

function Remove({ id, tool, label }: { id: string; tool: "cancel" | "done"; label: string }) {
  return (
    <form action={laterAction}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="tool" value={tool} />
      <button type="submit" className="btn btn-ghost min-h-12">{label}</button>
    </form>
  );
}

// /messages/scheduled (BarnLine M34): my messages waiting to go out (paused ones say why) and my reminders.
export async function ScheduledPage() {
  const [s, r, tz] = await Promise.all([listScheduled(), listReminders(), getTz()]);
  const card = "flex items-start gap-2 p-3";
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Scheduled</h1>
      <h2 className="text-[19px]">Messages to send later</h2>
      {s.state === "error" ? <LoadFailed what="scheduled messages" href="/messages/scheduled" />
        : s.rows.length === 0 ? <EmptyState icon="clock" title="Nothing scheduled" body="In a conversation, open Send later under the message box." />
        : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
            {s.rows.map((m) => (
              <li key={m.id} className={card}>
                <Link href={`/messages/${m.thread_id}`} className="grid min-h-12 flex-1 gap-0.5 no-underline">
                  <span className="text-[13.5px] font-semibold text-muted">
                    {m.status === "paused" ? "Paused" : when(m.send_at, tz)} · {REPEATS.find((x) => x.key === m.repeat_rule)?.label}
                  </span>
                  <span className="line-clamp-2 text-ink">{m.body}</span>
                  {m.status === "paused" && <span className="text-[14px] text-gold-ink">Not sent: {m.paused_reason}</span>}
                </Link>
                <Remove id={m.id} tool="cancel" label="Cancel" />
              </li>
            ))}
          </ul>
        )}
      <h2 className="text-[19px]">Reminders</h2>
      {r.state === "error" ? <LoadFailed what="reminders" href="/messages/scheduled" />
        : r.rows.length === 0 ? <p className="text-muted">No reminders. Open a message&rsquo;s actions and pick Remind me.</p>
        : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
            {r.rows.map((x) => (
              <li key={x.id} className={card}>
                <Link href={`/messages/${x.thread_id}#m-${x.message_id}`} className="grid min-h-12 flex-1 gap-0.5 no-underline">
                  <span className="text-[13.5px] font-semibold text-muted">{when(x.remind_at, tz)}</span>
                  <span className="line-clamp-2 text-ink">{x.body || "A file"}</span>
                </Link>
                <Remove id={x.id} tool="done" label="Clear" />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
