"use client";
import { useOutbox } from "../../hooks/use-outbox";

/** Messages written without a signal keep trying from the inbox too. */
export function WaitingLine({ me }: { me: string }) {
  const n = useOutbox(me).length;
  return n ? <p role="status" className="notice mb-3">{n === 1 ? "1 message is waiting to send." : `${n} messages are waiting to send.`}</p> : null;
}
