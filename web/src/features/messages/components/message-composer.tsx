"use client";
import { sendMessageAction } from "../actions/send-message-action";
import { SendBox } from "./send-box";

// The send box at the bottom of a conversation.
export function MessageComposer({ threadId }: { threadId: string }) {
  return <SendBox action={sendMessageAction} hidden={{ thread: threadId }} label="Write a message" placeholder="Write a message" sticky />;
}
