import { sendMessageAction } from "../actions/send-message-action";
import { sendLimits } from "../services/send-limits";
import { AttachBar } from "./attach-bar";
import { SendBox } from "./send-box";

// The send box in a conversation: text, plus photo, file and voice (limits from the admin panel).
export async function MessageComposer({ threadId }: { threadId: string }) {
  const limits = await sendLimits();
  return (
    <SendBox action={sendMessageAction} hidden={{ thread: threadId }} label="Write a message" placeholder="Write a message" sticky
      extra={<AttachBar threadId={threadId} voiceSeconds={limits.voiceSeconds} fileMb={limits.fileMb} />} />
  );
}
