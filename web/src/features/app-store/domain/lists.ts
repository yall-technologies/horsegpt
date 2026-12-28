import { CATEGORY_ORDER } from "../config/looks.ts";
import type { AppPicks, StoreApp } from "./types";

export type AppGroup = { category: string; apps: StoreApp[] };

/** Apps this member can open from a list: in the store, switched on, and not a second name for another tile. */
export const listed = (apps: readonly StoreApp[]) => apps.filter((a) => a.inStore && a.isOn && !a.sameAs);

/** Second names find their app too: typing StableBook shows the app that has the horses. */
export function findApps(apps: readonly StoreApp[], words: string): StoreApp[] {
  const q = words.trim().toLowerCase();
  if (!q) return [...apps];
  const hit = (a: StoreApp) => [a.name, a.tagline, a.category, a.description].some((t) => t.toLowerCase().includes(q));
  const byName = (a: StoreApp) => (a.name.toLowerCase().startsWith(q) ? 0 : a.name.toLowerCase().includes(q) ? 1 : 2);
  return apps.filter((a) => a.inStore && a.isOn && hit(a)).sort((a, b) => byName(a) - byName(b) || a.order - b.order);
}

export function grouped(apps: readonly StoreApp[]): AppGroup[] {
  const map = new Map<string, StoreApp[]>();
  for (const a of apps) map.set(a.category, [...(map.get(a.category) ?? []), a]);
  const place = (c: string) => { const i = CATEGORY_ORDER.indexOf(c); return i < 0 ? CATEGORY_ORDER.length : i; };
  return [...map].map(([category, list]) => ({ category, apps: list })).sort((a, b) => place(a.category) - place(b.category));
}

export function pinned(apps: readonly StoreApp[], picks: AppPicks): StoreApp[] {
  const byKey = new Map(apps.map((a) => [a.key, a]));
  const seen = new Set<string>();
  return picks.pins.flatMap((k) => {
    const a = byKey.get(k);
    const real = a?.sameAs ? byKey.get(a.sameAs) : a;
    if (!real || !real.isOn || seen.has(real.key)) return [];
    seen.add(real.key);
    return [real];
  });
}

export const recent = (apps: readonly StoreApp[], max: number) =>
  listed(apps).filter((a) => a.lastOpenedAt).sort((a, b) => Date.parse(b.lastOpenedAt!) - Date.parse(a.lastOpenedAt!)).slice(0, max);

export const picksOf = (apps: readonly StoreApp[]): AppPicks => ({
  pins: apps.filter((a) => a.pinOrder !== null).sort((a, b) => a.pinOrder! - b.pinOrder!).map((a) => a.key),
  hidden: apps.filter((a) => a.hidden).map((a) => a.key),
  onPage: apps.filter((a) => a.onPage).map((a) => a.key),
});

/** The next pin list, or null when there is no room. */
export function withPin(pins: readonly string[], key: string, on: boolean, max: number): string[] | null {
  const rest = pins.filter((k) => k !== key);
  if (!on) return rest;
  return rest.length >= max ? null : [...rest, key];
}

export function movePin(pins: readonly string[], key: string, by: -1 | 1): string[] {
  const at = pins.indexOf(key), to = at + by;
  if (at < 0 || to < 0 || to >= pins.length) return [...pins];
  const next = [...pins];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}
