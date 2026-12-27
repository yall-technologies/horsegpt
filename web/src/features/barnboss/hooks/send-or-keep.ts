"use client";
import { put, settle, type Waiting } from "../domain/waiting";
import { everyone, phoneDay, read, store } from "./kept";

export type Told = { ok: boolean; message: string };
export type Work = Pick<Waiting, "kind" | "target" | "label" | "args" | "on" | "anyDay"> & { ref?: string };
export const KEPT = "No signal. It's kept on this phone and sends when you're back.";
const LOST = "No signal, and this phone couldn't keep it. Try again.";

type When = Pick<Waiting, "day" | "at">;

function keep({ ref = crypto.randomUUID(), ...w }: Work, when: When): Told {
  const { me } = read();
  const next = me ? put(everyone(), { ...w, ...when, ref, who: me }) : null;
  return next && store(next) ? { ok: true, message: KEPT } : { ok: false, message: LOST };
}

/** Saves now when there is signal. When there isn't, the phone keeps the work and sends it later. */
export async function sendOrKeep<T extends Told>(work: Work, send: () => Promise<T>): Promise<T | Told> {
  // Written down at the tap, so a slow try that fails after midnight still counts for the day it was done.
  const when: When = { day: phoneDay(), at: new Date().toISOString() };
  if (!navigator.onLine) return keep(work, when);
  try {
    const r = await send();
    const { me } = read();
    if (r.ok && me) { const list = everyone(), rest = settle(list, { ...work, who: me, day: when.day }); if (rest.length !== list.length) store(rest); }
    return r;
  } catch { return keep(work, when); }
}
