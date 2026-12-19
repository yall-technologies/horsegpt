import Link from "next/link";
import { timeAgo } from "@features/social-feed";
import { Icon, cx } from "@core/ui";
import type { Message } from "../services/list-messages";
import type { ActionSwitches } from "../services/action-switches";
import { MessageAttachments, type PieceView } from "./message-attachments";
import { MessageActions } from "./message-actions";
import { ReactionChips } from "./reaction-chips";
import { RichText } from "./rich-text";
import { ChatObjectView } from "./chat-object-view";
import type { ChatObject } from "../domain/chat-object";
import type { SharedLocation } from "../domain/location";
import { LocationView } from "./location-view";
import { CallLineView } from "./call-line-view";
import { MessageButtons } from "./message-buttons";
import type { ChatButton } from "../domain/button";
import { AUTO_LABEL } from "../domain/auto-reply";
import type { ViewOnce } from "../services/protect-extras";
import type { PublicJwk } from "../domain/sealed-crypto";
import { ViewOncePiece } from "./view-once-piece";
import { SealedText } from "./sealed-text";

// One message: sender (group chats), the message it answers, text, files, reactions, time, Read/Sent and the actions sheet.
export function MessageBubble({ threadId, m, who, showName, status, links, on, now, translated, object, spot, buttons, view, once, box }: {
  threadId: string; m: Message; who: string; showName: boolean; status: string | null; links: Map<string, string>;
  on: ActionSwitches; now: Date; translated?: string; object?: ChatObject; spot?: SharedLocation; buttons?: ChatButton[]; view: PieceView & { describe: boolean; calls: boolean };
  once?: ViewOnce; box?: { me: string; box: string; keys: { id: string; jwk: PublicJwk }[] };
}) {
  return (
    <li id={`m-${m.id}`} className={cx("flex", m.from_me ? "justify-end" : "justify-start")}>
      <div className={cx("grid max-w-[85%] gap-1 md:max-w-[70%]", m.from_me && "justify-items-end")}>
        {showName && <span className="px-1 text-[13.5px] font-semibold text-muted">{m.sender_name}</span>}
        <div className={cx("grid gap-2 rounded-[18px] border px-4 py-2.5 text-[16.5px]",
          m.from_me ? "rounded-br-[6px] border-line bg-side" : "rounded-bl-[6px] border-line bg-card")}>
          <span className="sr-only">{who}: </span>
          {m.reply && (
            <Link href={`#m-${m.reply.id}`} className="grid rounded-[10px] border-l-4 border-teal bg-soft px-3 py-1.5 text-[14.5px]">
              <span className="font-semibold">{m.reply.name || "Earlier message"}</span>
              <span className="line-clamp-2 text-muted">{m.reply.body || "Message no longer available"}</span>
            </Link>
          )}
          {m.auto && <span className="text-[13px] font-semibold text-muted">{AUTO_LABEL[m.auto]}</span>}
          {m.call && <CallLineView threadId={threadId} l={m.call} canCall={view.calls} />}
          {box ? <SealedText me={box.me} box={box.box} keys={box.keys} /> : once ? <ViewOncePiece messageId={m.id} v={once} /> : m.body && <RichText text={m.body} rich={m.rich} />}
          {translated && translated !== m.body && (
            <p className="border-t border-line pt-2 text-[15.5px]"><span className="text-[13px] font-semibold text-muted">Translated · </span>{translated}</p>
          )}
          {object && !m.hidden && <ChatObjectView threadId={threadId} messageId={m.id} o={object} />}
          {spot && !m.hidden && <LocationView threadId={threadId} l={spot} />}
          {buttons && buttons.length > 0 && !m.hidden && <MessageButtons buttons={buttons} />}
          <MessageAttachments files={m.attachments} links={links} transcript={m.transcript} view={view} />
        </div>
        <ReactionChips threadId={threadId} m={m} canReact={on.reactions} />
        {m.threadReplies > 0 && (
          <Link href={`/messages/${threadId}/t/${m.id}`} className="inline-flex min-h-11 items-center gap-1 px-1 text-[14.5px] font-semibold">
            <span className="num">{m.threadReplies}</span> {m.threadReplies === 1 ? "reply" : "replies"} in thread
          </Link>
        )}
        {m.hidden && <p className="px-1 text-[13.5px] text-gold-ink">Hidden by an admin. Others can&rsquo;t see it.</p>}
        <div className="flex flex-wrap items-center gap-1 px-1 text-[13.5px] text-muted">
          {m.pinned && <span className="inline-flex items-center gap-0.5"><Icon name="pin" size={14} />Pinned ·</span>}
          <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
          {m.edited && <span>· Edited</span>}
          {status && <span>· {status}</span>}
          <MessageActions threadId={threadId} m={m} on={on} describe={view.describe} />
        </div>
      </div>
    </li>
  );
}
