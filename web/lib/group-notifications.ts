// Puts notifications that say the same thing in one row ("Ann, Bo and 3 others"), newest first. Pure, unit tested.
type Row = { id: string; kind: string; title: string; link: string | null; actor_name: string | null; read_at: string | null };
export type NotificationGroup<T extends Row> = { id: string; latest: T; items: [T, ...T[]]; sameLink: boolean };

const NAMES_SHOWN = 2;
// A new follower's link opens that follower, so follows are grouped without looking at the link.
const LINK_VARIES = new Set(["new_follower"]);
const keyOf = (n: Row) => JSON.stringify([n.kind, n.title, n.read_at ? "read" : "new", LINK_VARIES.has(n.kind) ? "" : n.link]);

export function groupNotifications<T extends Row>(rows: readonly T[]): NotificationGroup<T>[] {
  const groups = new Map<string, [T, ...T[]]>();
  for (const n of rows) {
    const key = keyOf(n);
    const list = groups.get(key);
    if (list) list.push(n);
    else groups.set(key, [n]);
  }
  return [...groups.values()].map((items) => ({
    id: items[0].id, latest: items[0], items, sameLink: items.every((n) => n.link === items[0].link),
  }));
}

// Each name once: "Ann", "Ann and Bo", "Ann, Bo and 1 other". Empty when nobody is named.
export function whoDidIt(items: readonly Row[]): string {
  const names = [...new Set(items.map((n) => n.actor_name).filter((x): x is string => Boolean(x)))];
  const shown = names.slice(0, NAMES_SHOWN);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} ${more === 1 ? "other" : "others"}`;
  return shown.join(" and ");
}
