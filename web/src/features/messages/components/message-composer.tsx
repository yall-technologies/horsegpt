import Link from "next/link";
import { Icon } from "@core/ui";
import { sendMessageAction } from "../actions/send-message-action";
import { editMessageAction } from "../actions/edit-message-action";
import { sendLimits } from "../services/send-limits";
import type { Message } from "../services/list-messages";
import { AttachBar } from "./attach-bar";
import { SendBox } from "./send-box";
import { MentionPicker } from "./mention-picker";
import { ScheduleFields } from "./schedule-fields";
import { PlusSheet } from "./plus-sheet";
import type { ActionSwitches } from "../services/action-switches";
import { mentionChoices } from "../services/mention-choices";
import { mediaSwitches } from "../services/media-switches";
import { mediaPrefs } from "../services/media-prefs";
import { stickerPacks } from "../services/sticker-packs";
import { everywhereReads } from "../services/everywhere-reads";
import { catchUpState } from "../services/catch-up-state";
import { translateLanguages } from "../services/translate-languages";
import { HelpWrite } from "./help-write";
import { SavedReplyPicker } from "./saved-reply-picker";
import type { SavedReply } from "../services/page-tools";
import { protectState } from "../services/protect-state";
import { protectExtras } from "../services/protect-extras";
import { myIdentity } from "../services/my-identity";
import { SealedComposer } from "./sealed-composer";

// The send box in a conversation: text, plus photos, files, voice, video notes, scans and stickers (limits from the admin panel). With a reply it
// shows the message being answered; with root it answers in that message's side thread; with an edit it becomes the
// edit box for that message; with topic it posts in that topic (text and mentions). @ Mention puts a member's handle in the text.
export async function MessageComposer({ threadId, replyTo, editing, root, topic, mentionAll, canSchedule, on, savedReplies, lastMine }: {
  threadId: string; replyTo?: Message | null; editing?: Message | null; root?: string; topic?: string; mentionAll?: boolean; canSchedule?: boolean; savedReplies?: SavedReply[];
  on?: ActionSwitches; lastMine?: string | null;
}) {
  const cancel = <Link href={`/messages/${threadId}`} className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="close" size={18} />Cancel</Link>;
  if (editing) {
    return (
      <SendBox action={editMessageAction} hidden={{ thread: threadId, message: editing.id }} label="Edit your message" placeholder="Edit your message"
        sticky initial={editing.body} submitLabel="Save"
        extra={<div className="flex items-center justify-between gap-2 text-[14.5px]"><span className="font-semibold">Editing your message. Everyone sees &ldquo;Edited&rdquo;.</span>{cancel}</div>} />
    );
  }
  const protect = await protectState(threadId);
  if (protect?.sealed) {
    const [me, extras] = await Promise.all([myIdentity(), protectExtras(threadId, [], true)]);
    return me ? <SealedComposer threadId={threadId} me={me.id} keys={extras.keys} /> : null;
  }
  const [limits, choices, media, prefs, ai, ev] = await Promise.all([sendLimits(), mentionChoices(threadId), mediaSwitches(), mediaPrefs(), catchUpState(threadId), everywhereReads({ fallback: threadId })]);
  const help = ai.helpWrite ? <HelpWrite threadId={threadId} languages={await translateLanguages()} /> : null;
  const stickers = media.stickers ? await stickerPacks() : [];
  const hidden: Record<string, string> = { thread: threadId };
  if (topic) return <SendBox action={sendMessageAction} hidden={{ thread: threadId, topic }} label="Write in this topic" placeholder="Write in this topic" sticky
    extra={<><MentionPicker choices={choices.rows} allowAll={Boolean(mentionAll)} />{help}</>} />;
  if (root) hidden.thread_root = root;
  else if (replyTo) hidden.reply_to = replyTo.id;
  const quote = replyTo && (
    <div className="flex items-start justify-between gap-2 rounded-[12px] border-l-4 border-teal bg-soft px-3 py-2 text-[14.5px]">
      <span className="grid"><span className="font-semibold">Replying to {replyTo.from_me ? "yourself" : replyTo.sender_name}</span>
        <span className="line-clamp-2 text-muted">{replyTo.body || "A file"}</span></span>
      {cancel}
    </div>
  );
  return (
    <SendBox action={sendMessageAction} hidden={hidden}
      label="Write a message" placeholder={root ? "Answer in this thread" : replyTo ? "Write your reply" : "Write a message"} sticky
      upHref={lastMine && !root ? `/messages/${threadId}?edit=${lastMine}` : undefined} textPhone={ev.fallback ?? undefined}
      extra={<>{!root && quote}<MentionPicker choices={choices.rows} allowAll={Boolean(mentionAll)} />{savedReplies && <SavedReplyPicker replies={savedReplies} />}{canSchedule && !root && !replyTo && <ScheduleFields />}{on && !root && <PlusSheet threadId={threadId} on={on} />}<AttachBar threadId={threadId} limits={limits} media={media} hdDefault={prefs.hdDefault} stickers={stickers} viewOnce={Boolean(protect?.viewOnceOk) && !root} />{help}
        {ai.stickers && !root && <Link href={`/messages/${threadId}/sticker`} className="inline-flex min-h-11 items-center text-[14.5px] font-semibold">Make a sticker from a photo</Link>}</>} />
  );
}
