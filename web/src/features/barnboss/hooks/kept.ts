"use client";
import { readKept, type Waiting } from "../domain/waiting";

// The work this phone is holding, in one place for every barn screen. It lives in the phone's own storage, so closing
// the app doesn't lose it, and it is only ever shown to and sent by the member who did it.
const KEY = "barn-waiting";
export type Kept = { me: string | null; pageDay: string; today: string; mine: readonly Waiting[] };
const NOTHING: Kept = { me: null, pageDay: "", today: "", mine: [] };
let now: Kept = NOTHING;
let raw: string | null = null;
const watchers = new Set<() => void>();

/** Today on this phone, as the barn's screens write it. */
export function phoneDay(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const everyone = (): Waiting[] => readKept(stored());

/** Reads the phone again and tells the screens when something is different. */
export function refresh(who?: { me: string | null; pageDay: string }) {
  const next = stored(), today = phoneDay();
  if (!who && next === raw && today === now.today) return;
  raw = next;
  const me = who ? who.me : now.me;
  now = { me, pageDay: who ? who.pageDay : now.pageDay, today, mine: readKept(next).filter((w) => w.who === me) };
  watchers.forEach((tell) => tell());
}
export function store(list: readonly Waiting[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { return false; }
  refresh();
  return true;
}
const heard = (e: StorageEvent) => { if (e.key === KEY) refresh(); };
export function watch(tell: () => void) {
  if (!watchers.size) window.addEventListener("storage", heard);
  watchers.add(tell);
  return () => { watchers.delete(tell); if (!watchers.size) window.removeEventListener("storage", heard); };
}
export const read = () => now;
export const readNothing = () => NOTHING;
