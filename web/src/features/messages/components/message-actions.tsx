import Link from "next/link";
import { Icon, buttonClass, cx } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { CopyButton } from "@core/ui/copy-button";
import { QUICK_REACTIONS } from "../domain/reaction";
import type { Message } from "../services/list-messages";
import type { ActionSwitches } from "../services/action-switches";
import { deleteMessageAction } from "../actions/delete-message-action";
import { messageToolAction } from "../actions/message-tool-action";
import { ReportButton } from "./report-button";
import { ActionSheet } from "./action-sheet";
import { laterAction } from "../actions/later-action";
import { REMIND_HOURS } from "../domain/repeat";

const row = "flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 text-left font-semibold hover:bg-soft";

// The message actions sheet (BarnLine M16): react, reply, reply in thread, translate, copy, edit, describe photo, pin, remind me, save, delete or
// report. A fold-out, so it works with one thumb and without scripts; each action is hidden when Admin Studio turns it
// off.
export function MessageActions({ threadId, m, on, describe }: { threadId: string; m: Message; on: ActionSwitches; describe: boolean }) {
  const hasPhoto = m.attachments.some((a) => a.kind === "photo" || a.kind === "video");
  const tool = (name: string, flip: boolean) => (
    <><input type="hidden" name="message" value={m.id} /><input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="tool" value={name} /><input type="hidden" name="on" value={flip ? "1" : "0"} /></>
  );
  return (
    <ActionSheet label="Message actions" summary={<Icon name="more" size={18} />}
      className={cx(buttonClass("ghost", "sm", "min-h-11 list-none px-2 [&::-webkit-details-marker]:hidden"))}>
      <div className={cx("absolute z-20 mt-1 grid w-[min(20rem,85vw)] gap-1 rounded-[16px] border border-line bg-card p-2 shadow-lg",
        m.from_me ? "right-0" : "left-0")}>
        {on.reactions && !m.hidden && (
          <div className="flex flex-wrap gap-1 border-b border-line pb-2" aria-label="React">
            {QUICK_REACTIONS.map((e) => (
              <form key={e} action={messageToolAction}>{tool("react", true)}<input type="hidden" name="emoji" value={e} />
                <button type="submit" aria-label={`React ${e}`} className="min-h-11 min-w-11 rounded-full text-[22px] hover:bg-soft">{e}</button>
              </form>
            ))}
            <form action={messageToolAction} className="flex items-center gap-1">{tool("react", true)}
              <label className="sr-only" htmlFor={`emoji-${m.id}`}>Any emoji</label>
              <input id={`emoji-${m.id}`} name="emoji" maxLength={32} required placeholder="Any" className="input min-h-11 w-16 text-center" />
              <button type="submit" className={buttonClass("secondary", "sm", "min-h-11")}>Add</button>
            </form>
          </div>
        )}
        {!m.hidden && <Link href={`/messages/${threadId}?reply=${m.id}`} className={row}><Icon name="arrowRight" size={18} />Reply</Link>}
        {on.threads && !m.hidden && <Link href={`/messages/${threadId}/t/${m.id}`} className={row}><Icon name="chat" size={18} />Reply in thread</Link>}
        {on.translate && !m.from_me && m.body && <Link href={`/messages/${threadId}?tr=${m.id}#m-${m.id}`} className={row}><Icon name="globe" size={18} />Translate</Link>}
        {m.body && <CopyButton text={m.body} label="Copy text" />}
        {on.edit && m.from_me && !m.hidden && m.body && <Link href={`/messages/${threadId}?edit=${m.id}`} className={row}><Icon name="pencil" size={18} />Edit</Link>}
        {describe && m.from_me && !m.hidden && hasPhoto && <Link href={`/messages/m/${m.id}/describe`} className={row}><Icon name="image" size={18} />Describe photo</Link>}
        {m.from_me && m.edited && <Link href={`/messages/m/${m.id}/history`} className={row}><Icon name="clock" size={18} />Earlier versions</Link>}
        {on.pins && !m.hidden && (
          <form action={messageToolAction}>{tool("pin", !m.pinned)}
            <button type="submit" className={row}><Icon name="pin" size={18} />{m.pinned ? "Unpin" : "Pin for everyone"}</button>
          </form>
        )}
        {on.reminders && !m.hidden && (
          <form action={laterAction} className="flex items-center gap-1 px-1">
            <input type="hidden" name="id" value={m.id} /><input type="hidden" name="tool" value="remind" />
            <label htmlFor={`remind-${m.id}`} className="sr-only">Remind me</label>
            <select id={`remind-${m.id}`} name="hours" className="input min-h-11 flex-1">
              {REMIND_HOURS.map((h) => <option key={h.hours} value={h.hours}>{h.label}</option>)}
            </select>
            <button type="submit" className={buttonClass("secondary", "sm", "min-h-11")}><Icon name="clock" size={18} />Remind me</button>
          </form>
        )}
        {on.saved && (
          <form action={messageToolAction}>{tool("save", !m.saved)}
            <button type="submit" className={row}><Icon name="bookmark" size={18} />{m.saved ? "Remove from Saved" : "Save"}</button>
          </form>
        )}
        {m.from_me ? (
          <form action={deleteMessageAction}>
            <input type="hidden" name="message" value={m.id} /><input type="hidden" name="thread" value={threadId} />
            <ConfirmButton label="Delete" confirmLabel="Tap again to delete for everyone" className={row} />
          </form>
        ) : <ReportButton kind="message" id={m.id} what="this message" compact />}
      </div>
    </ActionSheet>
  );
}
