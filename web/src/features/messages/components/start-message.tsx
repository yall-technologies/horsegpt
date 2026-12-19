"use client";
import { startMessageAction } from "../actions/start-message-action";
import { SendBox } from "./send-box";

// The first message to a member picked on the New message screen.
export function StartMessage({ to, name }: { to: string; name: string }) {
  return <SendBox action={startMessageAction} hidden={{ to }} label={`Message to ${name}`} placeholder="Say hello" rows={3} />;
}
