import type { SendExtra } from "./types";

// Messages written without a signal wait on the phone, in order, and go out by themselves when it comes back.
export type Waiting = { chat: string; body: string; extra: SendExtra; at: string; error?: string };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const KEY = "hg.messages.waiting";
const DRAFT = "hg.messages.draft.";
const WAITING_MAX = 100;

const isWaiting = (v: unknown): v is Waiting => typeof v === "object" && v !== null && typeof (v as Waiting).chat === "string" && typeof (v as Waiting).extra?.client === "string";

export function readWaiting(store: Store): Waiting[] {
  try {
    const v: unknown = JSON.parse(store.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter(isWaiting) : [];
  } catch { return []; }
}
function write(store: Store, list: Waiting[]): Waiting[] {
  try {
    if (list.length) store.setItem(KEY, JSON.stringify(list.slice(-WAITING_MAX))); else store.removeItem(KEY);
  } catch { /* a full phone still sends while the page is open */ }
  return list;
}
export const addWaiting = (store: Store, w: Waiting) => write(store, [...readWaiting(store).filter((x) => x.extra.client !== w.extra.client), w]);
export const dropWaiting = (store: Store, client: string) => write(store, readWaiting(store).filter((x) => x.extra.client !== client));
export const failWaiting = (store: Store, client: string, error?: string) => write(store, readWaiting(store).map((x) => (x.extra.client === client ? { ...x, error } : x)));

export const readDraft = (store: Store, chat: string): string => { try { return store.getItem(DRAFT + chat) ?? ""; } catch { return ""; } };
export function saveDraft(store: Store, chat: string, text: string) {
  try { if (text.trim()) store.setItem(DRAFT + chat, text); else store.removeItem(DRAFT + chat); } catch { /* nothing to do */ }
}
