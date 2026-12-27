import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { LoadFailed } from "@/components/social/states";
import { cancelLater } from "../../actions/cancel-later";
import { errorText } from "../../domain/error-text";
import { laterNotice } from "../../domain/later-words";
import type { Repeats } from "../../domain/types";
import { laterItems } from "../../services/later-items";
import { laterState } from "../../services/later-state";
import { sendDue } from "../../services/send-due";
import { LocalTime } from "../parts/local-time";

const OFTEN: Record<Repeats, string> = { none: "", daily: "every day", weekly: "every week", monthly: "every month" };

export async function LaterPage() {
  await sendDue();
  const [r, state] = await Promise.all([laterItems(), laterState()]);
  const notice = laterNotice(state);
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Send later" sub="Messages set to go out by themselves, and your reminders about messages." />
      {notice && r.rows.length > 0 ? <p className="notice mb-4">{notice}</p> : null}
      {r.state === "error" ? <LoadFailed what="your list" href="/messages/later" /> : r.rows.length === 0 ? (
        <EmptyState icon="clock" title="Nothing waiting" body="In a chat, tap the plus sign, then Send a message later." action={{ label: "Open messages", href: "/messages" }} />
      ) : (
        <ul className="grid gap-3">
          {r.rows.map((l) => (
            <li key={l.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <p className="text-[14.5px] text-muted">{l.kind === "send" ? "Message to " : "Reminder from "}<Link href={`/messages/${l.chat}`} className="font-semibold">{l.title}</Link></p>
              <p className="whitespace-pre-wrap long-text" data-no-translate>{l.body}</p>
              <p className="font-semibold"><LocalTime iso={l.due_at} show="due" />{OFTEN[l.repeats] ? `, ${OFTEN[l.repeats]}` : ""}</p>
              {l.status === "failed" ? <p role="alert" className="error-box">It didn&rsquo;t send. {errorText(l.why ?? "", "Open the chat and send it yourself.")}</p> : null}
              {l.status === "waiting" && l.why ? <p className="notice">The last one didn&rsquo;t send. {errorText(l.why)}</p> : null}
              <form action={cancelLater}><input type="hidden" name="id" value={l.id} /><ConfirmButton label={l.status === "failed" ? "Clear this message" : "Cancel it"} confirmLabel="Tap again to confirm" className={buttonClass("secondary", "sm")} /></form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
