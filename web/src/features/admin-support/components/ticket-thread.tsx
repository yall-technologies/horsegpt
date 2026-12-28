import type { TicketMessage } from "../server/support";
import { cx } from "@core/ui/cx";

const at = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });

// The messages on one support ticket, oldest first. Support replies sit on cream; the member's on white.
export function TicketThread({ messages, viewer }: { messages: TicketMessage[]; viewer: "member" | "admin" }) {
  const shown = viewer === "admin" ? messages : messages.filter((m) => !m.internal);
  if (shown.length === 0) return <p className="text-muted">No messages on this ticket.</p>;
  return (
    <ol className="grid gap-3" aria-label="Messages, oldest first">
      {shown.map((m) => {
        const support = m.author === "support";
        const who = m.internal ? "Note for staff only. The member never sees this." : support ? "HorseGPT support" : viewer === "member" ? "You" : "Member";
        return (
          <li key={m.id} className={cx("grid gap-1 rounded-[16px] border p-4", m.internal ? "ml-4 border-dashed border-gold-line bg-gold-soft" : cx("border-line", support ? "bg-side" : "bg-card"))}>
            <p className="text-[14px] text-muted"><span className="font-semibold text-ink">{who}</span> · <span className="tabular-nums">{at(m.created_at)}</span></p>
            <p className="whitespace-pre-wrap long-text">{m.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
