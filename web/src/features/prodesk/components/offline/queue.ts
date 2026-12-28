// What is waiting on this phone, kept under one key per member. Pure over a small store, so it can be tested without a browser.
import type { Kept, Waiting } from "../../domain/visit-item";

export type Store = Pick<Storage, "getItem" | "setItem">;
export const queueKey = (member: string): string => `horsegpt:pro-waiting:${member}`;

export function parseQueue(raw: string | null): Kept[] {
  try {
    const found: unknown = JSON.parse(raw || "[]");
    return Array.isArray(found) ? (found as Kept[]).filter((i) => typeof i?.id === "string") : [];
  } catch {
    return [];
  }
}

export function list(store: Store, key: string): Kept[] {
  try { return parseQueue(store.getItem(key)); } catch { return []; }
}

const write = (store: Store, key: string, items: Kept[]): boolean => {
  try { store.setItem(key, JSON.stringify(items)); return true; } catch { return false; }
};

/** The newest save of a thing replaces the one kept before it. A visit waiting to be finished stays finished. */
export function add(store: Store, key: string, item: Waiting): boolean {
  const items = list(store, key), old = items.find((i) => i.id === item.id);
  const next = item.kind === "visit" && old?.kind === "visit" && !old.refused ? { ...item, finish: item.finish || old.finish } : item;
  return write(store, key, [...items.filter((i) => i.id !== item.id), next]);
}

/** Takes one off. Given a time, only when it wasn't replaced by a newer save since then. */
export function remove(store: Store, key: string, id: string, at?: string): boolean {
  return write(store, key, list(store, key).filter((i) => i.id !== id || (at !== undefined && i.at !== at)));
}

/** Keeps one the server turned down, with the reason, unless a newer save replaced it since then. */
export function refuse(store: Store, key: string, id: string, at: string, reason: string): boolean {
  return write(store, key, list(store, key).map((i) => (i.id === id && i.at === at ? { ...i, refused: reason } : i)));
}
