"use client";
import { Icon, cx } from "@core/ui";
import { ScamWarning } from "@features/trust-safety";
import { ICON } from "../../config/ui";
import type { ChatMessage } from "../../domain/types";
import { usePress } from "../../hooks/use-press";
import { LocalTime } from "../parts/local-time";
import { Files } from "./files";
import { MessageText } from "./message-text";
import { Quote } from "./quote";
import { Reactions } from "./reactions";
import { SharedCard } from "./shared-card";

type Props = { m: ChatMessage; named: boolean; last: boolean; read: boolean; onOpen: () => void; onReply: () => void; refresh: () => Promise<void> };

export function Bubble({ m, named, last, read, onOpen, onReply, refresh }: Props) {
  const press = usePress(onOpen);
  const notes = [m.automatic && "Automatic reply", m.pinned && "Pinned", m.saved && "Saved", m.edited_at && "Edited", read && "Seen"].filter(Boolean);
  return (
    <div className={cx("group/m grid max-w-[88%] gap-1 md:max-w-[75%]", m.mine && "justify-items-end")}>
      {named ? <p className="px-1 text-[14px] font-semibold">{m.sender_name}</p> : null}
      <div className={cx("flex items-center gap-1", m.mine && "flex-row-reverse")}>
        <div {...press} className={cx("grid min-w-0 gap-2 rounded-[18px] border px-4 py-2.5 text-[16.5px]", m.mine ? "border-line bg-side" : "border-line bg-card", m.for_me && "border-gold bg-gold-soft",
          last && (m.mine ? "rounded-br-[6px]" : "rounded-bl-[6px]"))}>
          <span className="sr-only">{m.mine ? "You: " : `${m.sender_name}: `}</span>
          {m.reply ? <Quote reply={m.reply} /> : null}
          {m.hidden ? <p className="italic text-muted">Hidden by an admin.</p> : (
            <>
              {m.attachments.length ? <Files files={m.attachments} /> : null}
              {m.card ? <SharedCard m={m} card={m.card} refresh={refresh} /> : null}
              {m.body ? <MessageText body={m.body} /> : null}
            </>
          )}
        </div>
        <button type="button" onClick={onOpen} aria-label="Message options" className="grid h-11 w-9 shrink-0 place-items-center rounded-[10px] text-muted hover:bg-soft hover:text-ink md:opacity-0 md:focus-visible:opacity-100 md:group-hover/m:opacity-100"><Icon name="more" size={ICON.normal} /></button>
        <button type="button" onClick={onReply} className="hidden h-11 shrink-0 rounded-[10px] px-2 text-[14px] font-semibold text-muted hover:bg-soft hover:text-ink md:opacity-0 md:focus-visible:opacity-100 md:group-hover/m:inline-block md:group-hover/m:opacity-100">Reply</button>
      </div>
      <ScamWarning why={m.warn} />
      <Reactions m={m} refresh={refresh} />
      {last || notes.length ? <p className="flex flex-wrap gap-x-2 px-1 text-[13px] text-muted"><LocalTime iso={m.created_at} />{notes.map((n) => <span key={String(n)}>{n}</span>)}</p> : null}
    </div>
  );
}
