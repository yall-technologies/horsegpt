"use client";
import { useCallback, useEffect } from "react";
import { sendMessage } from "../actions/send-message";
import { useWaiting, waiting } from "./waiting-store";

const TRY_AGAIN_MS = 10_000;
let busy = false;

/** Sends what this member has waiting on this phone, oldest first. A lost signal stops the line and it tries again; a message that was refused is set aside with the reason. */
async function sendWaiting(me: string, sent?: () => Promise<void> | void) {
  if (busy) return;
  busy = true;
  try {
    for (let next = first(me); next; next = first(me)) {
      const r = await sendMessage(me, next.chat, next.body, next.extra).catch(() => null);
      if (!r || (!r.ok && !r.code)) return;
      if (r.ok) { await sent?.(); waiting.drop(next); } else waiting.fail(next, r.error);
    }
  } finally { busy = false; }
}
const first = (me: string) => waiting.list(me).find((w) => !w.error);

export function useOutbox(me: string, chat?: string, sent?: () => Promise<void> | void) {
  const list = useWaiting(me, chat);
  const go = useCallback(() => { void sendWaiting(me, sent); }, [me, sent]);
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
