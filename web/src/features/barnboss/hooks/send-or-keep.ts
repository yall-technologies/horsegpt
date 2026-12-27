"use client";
import { put, settle, type Waiting } from "../domain/waiting";
import { everyone, phoneDay, read, store } from "./kept";

export type Told = { ok: boolean; message: string };
export type Work = Pick<Waiting, "kind" | "target" | "label" | "args" | "on"> & { ref?: string };
export const KEPT = "No signal. It's kept on this phone and sends when you're back.";
const LOST = "No signal, and this phone couldn't keep it. Try again.";

function keep({ ref = crypto.randomUUID(), ...w }: Work): Told {
  const { me } = read();
  const next = me ? put(everyone(), { ...w, ref, who: me, day: phoneDay(), at: new Date().toISOString() }) : null;
  return next && store(next) ? { ok: true, message: KEPT } : { ok: false, message: LOST };
}

/** Saves now when there is signal. When there isn't, the phone keeps the work and sends it later. */
export async function sendOrKeep<T extends Told>(work: Work, send: () => Promise<T>): Promise<T | Told> {
  if (!navigator.onLine) return keep(work);
  try {
    const r = await send();
    if (r.ok) { const list = everyone(), rest = settle(list, read().me, work.target); if (rest.length !== list.length) store(rest); }
    return r;
  } catch { return keep(work); }
}
