import { movedTo } from "../../../core/config/moved-screens.ts";
import { iconNamed } from "../config/looks.ts";
import type { AppRow, MadeAppRow, StoreApp } from "./types";

export const MADE_PREFIX = "mini-";
export const madeHref = (id: string) => `/apps/made/${id}`;
const MADE_ORDER = 1_000_000;

const fromRow = (r: AppRow): StoreApp => ({
  key: r.app_key, name: r.name, tagline: r.tagline, description: r.description, category: r.category, icon: iconNamed(r.icon), tone: r.tone,
  href: movedTo(r.home_path) ?? r.home_path, order: r.sort_order, inStore: r.in_store, pinnable: r.pinnable, alwaysOn: r.always_on,
  adminOnly: r.audience === "admins", isOn: r.is_on, ageRating: r.age_rating, permissions: r.permissions,
  pinOrder: r.pin_order, hidden: r.hidden, onPage: r.on_page, opens: r.opens, lastOpenedAt: r.last_opened_at, sameAs: null, made: false, maker: null,
});

/** The apps with their real screens. When two apps are the same screen, the one that was there first keeps the tile. */
export function resolveApps(rows: readonly AppRow[]): StoreApp[] {
  const sorted = [...rows].sort((a, b) => a.sort_order - b.sort_order);
  const owner = new Map<string, string>();
  for (const native of [true, false]) {
    for (const r of sorted) {
      const to = movedTo(r.home_path);
      if ((to === undefined) === native && r.in_store && !owner.has(to ?? r.home_path)) owner.set(to ?? r.home_path, r.app_key);
    }
  }
  return sorted.map((r) => {
    const app = fromRow(r);
    const first = owner.get(app.href);
    return first && first !== app.key ? { ...app, sameAs: first } : app;
  });
}

export function fromMade(r: MadeAppRow): StoreApp {
  return {
    key: r.app_key, name: r.name, tagline: r.tagline, description: r.tagline, category: r.category, icon: iconNamed(r.icon), tone: r.tone,
    href: madeHref(r.id), order: MADE_ORDER, inStore: true, pinnable: true, alwaysOn: false, adminOnly: false, isOn: true, ageRating: "4+", permissions: [],
    pinOrder: r.pin_order, hidden: r.hidden, onPage: r.on_page, opens: r.opens, lastOpenedAt: r.last_opened_at, sameAs: null, made: true, maker: r.maker,
  };
}
