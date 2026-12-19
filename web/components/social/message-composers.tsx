"use client";
import { MESSAGE_MAX, TextSend } from "@features/social-feed";
import { sendAction, startAction } from "@/lib/data/message-actions";

// Private message boxes (Messages app's; built on Corral's text-and-send box).
export function MessageComposer({ threadId }: { threadId: string }) {
  return <TextSend action={sendAction} hidden={{ thread: threadId }} label="Write a message" placeholder="Write a message" max={MESSAGE_MAX} sendLabel="Send" sticky />;
}

export function StartMessage({ to, name }: { to: string; name: string }) {
  return <TextSend action={startAction} hidden={{ to }} label={`Message to ${name}`} placeholder="Say hello" max={MESSAGE_MAX} sendLabel="Send" rows={3} />;
}
