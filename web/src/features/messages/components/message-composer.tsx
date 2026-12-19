import Link from "next/link";
import { Icon } from "@core/ui";
import { sendMessageAction } from "../actions/send-message-action";
import { editMessageAction } from "../actions/edit-message-action";
import { sendLimits } from "../services/send-limits";
import type { Message } from "../services/list-messages";
import { AttachBar } from "./attach-bar";
import { SendBox } from "./send-box";

// The send box in a conversation: text, plus photo, file and voice (limits from the admin panel). With a reply it
// shows the message being answered; with an edit it becomes the edit box for that message.
export async function MessageComposer({ threadId, replyTo, editing }: { threadId: string; replyTo?: Message | null; editing?: Message | null }) {
  const cancel = <Link href={`/messages/${threadId}`} className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="close" size={18} />Cancel</Link>;
  if (editing) {
    return (
      <SendBox action={editMessageAction} hidden={{ thread: threadId, message: editing.id }} label="Edit your message" placeholder="Edit your message"
        sticky initial={editing.body} submitLabel="Save"
        extra={<div className="flex items-center justify-between gap-2 text-[14.5px]"><span className="font-semibold">Editing your message. Everyone sees &ldquo;Edited&rdquo;.</span>{cancel}</div>} />
    );
  }
  const limits = await sendLimits();
  const quote = replyTo && (
    <div className="flex items-start justify-between gap-2 rounded-[12px] border-l-4 border-teal bg-soft px-3 py-2 text-[14.5px]">
      <span className="grid"><span className="font-semibold">Replying to {replyTo.from_me ? "yourself" : replyTo.sender_name}</span>
        <span className="line-clamp-2 text-muted">{replyTo.body || "A file"}</span></span>
      {cancel}
    </div>
  );
  return (
    <SendBox action={sendMessageAction} hidden={replyTo ? { thread: threadId, reply_to: replyTo.id } : { thread: threadId }}
      label="Write a message" placeholder={replyTo ? "Write your reply" : "Write a message"} sticky
      extra={<>{quote}<AttachBar threadId={threadId} voiceSeconds={limits.voiceSeconds} fileMb={limits.fileMb} /></>} />
  );
}
