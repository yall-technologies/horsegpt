"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { NOTE_KEYS, NOTE_LABELS, type Waiting } from "../../domain/visit-item";
import { flush, throwAway } from "./outbox";
import { useQueue, useSendWaiting } from "./use-queue";

/** The words typed on a sheet, so a refused one can still be copied. */
const Typed = ({ item }: { item: Waiting }) => item.kind !== "visit" ? null : (
  <>{NOTE_KEYS.filter((k) => item.p[k]).map((k) => <p key={k} className="whitespace-pre-wrap text-[14.5px] long-text">{NOTE_LABELS[k]}: {item.p[k]}</p>)}</>
);

export function WaitingNote({ member }: { member: string }) {
  const { items, refused } = useQueue(member), [busy, setBusy] = useState(false), [held, setHeld] = useState("");
  useSendWaiting(member);
  const sendNow = async () => { setBusy(true); setHeld(await flush(member)); setBusy(false); };
  if (items.length === 0 && refused.length === 0) return null;
  return (
    <div className="grid gap-3">
      {refused.map((r) => (
        <div key={r.id} role="alert" className="error-box grid gap-2">
          <p className="font-semibold long-text">Not saved: {r.label}. {r.refused}</p>
          <Typed item={r} />
          <Button size="sm" onClick={() => throwAway(member, r.id)} className="justify-self-start">OK, clear this</Button>
        </div>
      ))}
      {items.length > 0 && (
        <section aria-label="Waiting to send" className="notice grid gap-2">
          <p role="status" className="font-semibold">{items.length} saved on this phone, waiting for signal</p>
          <ul className="grid gap-2">
            {items.map((i) => (
              <li key={i.id} className="grid gap-1">
                <span className="long-text">{i.label}</span>
                <details>
                  <summary className="flex min-h-12 cursor-pointer items-center underline">Throw away {i.label}</summary>
                  <div className="grid gap-2 pb-2">
                    <p>This was never sent. If you throw it away it is gone for good.</p>
                    <Button variant="danger" size="sm" onClick={() => throwAway(member, i.id)} className="justify-self-start">Yes, throw it away</Button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <p role="status" className="empty:hidden">{held}</p>
          <Button size="sm" onClick={() => void sendNow()} disabled={busy} className="justify-self-start">{busy ? "Sending…" : "Send now"}</Button>
        </section>
      )}
    </div>
  );
}
