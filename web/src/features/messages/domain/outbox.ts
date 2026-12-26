import type { SendExtra } from "./types";

// Messages written without a signal wait on the phone, in order, and go out by themselves when it comes back.
// Two people can share a phone, so everything kept here carries the member who wrote it, and only that member ever sees or sends it.
export type Waiting = { from: string; chat: string; body: string; extra: SendExtra; at: string; error?: string };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const WAITING_MAX = 100;
const listKey = (me: string) => `hg.messages.waiting.${me}`;
const draftKey = (me: string, chat: string) => `hg.messages.draft.${me}.${chat}`;

const isWaiting = (v: unknown, me: string): v is Waiting =>
  typeof v === "object" && v !== null && (v as Waiting).from === me && typeof (v as Waiting).chat === "string" && typeof (v as Waiting).extra?.client === "string";
const same = (a: Waiting, b: Waiting) => a.extra.client === b.extra.client;

export function readWaiting(store: Store, me: string): Waiting[] {
  try {
    const v: unknown = JSON.parse(store.getItem(listKey(me)) ?? "[]");
    return Array.isArray(v) ? v.filter((w) => isWaiting(w, me)) : [];
  } catch { return []; }
}
function write(store: Store, me: string, list: Waiting[]): Waiting[] {
  try {
    if (list.length) store.setItem(listKey(me), JSON.stringify(list.slice(-WAITING_MAX))); else store.removeItem(listKey(me));
  } catch { /* a full phone still sends while the page is open */ }
  return list;
}
export const addWaiting = (store: Store, w: Waiting) => write(store, w.from, [...readWaiting(store, w.from).filter((x) => !same(x, w)), w]);
export const dropWaiting = (store: Store, w: Waiting) => write(store, w.from, readWaiting(store, w.from).filter((x) => !same(x, w)));
export const failWaiting = (store: Store, w: Waiting, error?: string) => write(store, w.from, readWaiting(store, w.from).map((x) => (same(x, w) ? { ...x, error } : x)));

export const readDraft = (store: Store, me: string, chat: string): string => { try { return store.getItem(draftKey(me, chat)) ?? ""; } catch { return ""; } };
export function saveDraft(store: Store, me: string, chat: string, text: string) {
  try { if (text.trim()) store.setItem(draftKey(me, chat), text); else store.removeItem(draftKey(me, chat)); } catch { /* nothing to do */ }
}
