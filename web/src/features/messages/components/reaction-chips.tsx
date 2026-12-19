import { cx } from "@core/ui";
import type { Message } from "../services/list-messages";
import { messageToolAction } from "../actions/message-tool-action";

// Reaction chips under a bubble: tap one to add yours or take it off.
export function ReactionChips({ threadId, m, canReact }: { threadId: string; m: Message; canReact: boolean }) {
  if (m.reactions.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1 px-1" aria-label="Reactions">
      {m.reactions.map((r) => (
        <li key={r.emoji}>
          <form action={messageToolAction}>
            <input type="hidden" name="message" value={m.id} /><input type="hidden" name="thread" value={threadId} />
            <input type="hidden" name="tool" value="react" /><input type="hidden" name="emoji" value={r.emoji} />
            <input type="hidden" name="on" value={r.mine ? "0" : "1"} />
            <button type="submit" disabled={!canReact} aria-pressed={r.mine}
              aria-label={`${r.emoji} ${r.count}${r.mine ? ", yours. Tap to take it off" : ""}`}
              className={cx("inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-[15px]",
                r.mine ? "border-teal bg-soft" : "border-line bg-card")}>
              <span>{r.emoji}</span><span className="num text-[13.5px]">{r.count}</span>
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
