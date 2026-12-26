"use client";
import { useCallback, useEffect } from "react";
import { sendMessage } from "../actions/send-message";
import { useWaiting, waiting } from "./waiting-store";

const TRY_AGAIN_MS = 10_000;
let busy = false;

/** Sends what waits on this phone, oldest first. A lost signal stops the line and it tries again; a message that was refused is set aside with the reason. */
async function sendWaiting(sent?: () => Promise<void> | void) {
  if (busy) return;
  busy = true;
  try {
    for (let next = first(); next; next = first()) {
      const { chat, body, extra } = next;
      const r = await sendMessage(chat, body, extra).catch(() => null);
      if (!r || (!r.ok && !r.code)) return;
      if (r.ok) { await sent?.(); waiting.drop(extra.client); } else waiting.fail(extra.client, r.error);
    }
  } finally { busy = false; }
}
const first = () => waiting.list().find((w) => !w.error);

export function useOutbox(chat?: string, sent?: () => Promise<void> | void) {
  const list = useWaiting(chat);
  const go = useCallback(() => { void sendWaiting(sent); }, [sent]);
  const stuck = list.some((w) => !w.error);
  useEffect(() => {
    if (!stuck) return;
    go();
    const again = setInterval(go, TRY_AGAIN_MS);
    window.addEventListener("online", go);
    return () => { clearInterval(again); window.removeEventListener("online", go); };
  }, [stuck, go]);
  return list;
}
