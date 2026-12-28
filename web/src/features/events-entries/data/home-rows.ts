import "server-only";
import { ROW_SIZE } from "../config/finder";
import { weekendSpan } from "../domain/days";
import { finderHref } from "../domain/filters";
import { findEvents, finderNumbers, type Found } from "./find";
import { friendsGoing, namesBy } from "./friends";

export type HomeRow = { key: string; title: string; sub?: string; rows: Found[]; more?: { href: string; label: string } };

/** The rows a member sees before searching: each one is the finder with a different question, and links to its full list. */
export async function homeRows(today: string): Promise<{ rows: HomeRow[]; friends: Map<string, string[]> }> {
  const n = await finderNumbers();
  const weekend = weekendSpan(today);
  const [friends, thisWeekend, money, fresh] = await Promise.all([
    friendsGoing(), findEvents({ ...weekend, limit: ROW_SIZE }),
    findEvents({ from: today, added: n.events_big_money_dollars, sort: "money", limit: ROW_SIZE }),
    findEvents({ from: today, sort: "new", limit: ROW_SIZE }),
  ]);
  const ids = new Set(friends.keys());
  const withFriends = ids.size ? (await findEvents({ from: today })).rows.filter((e) => ids.has(e.id)) : [];
  return {
    friends: namesBy(friends),
    rows: [
      { key: "friends", title: "People you follow are going", rows: withFriends.slice(0, ROW_SIZE) },
      { key: "weekend", title: "This weekend", rows: thisWeekend.rows, more: thisWeekend.total > ROW_SIZE ? { href: finderHref(weekend), label: `All ${thisWeekend.total} this weekend` } : undefined },
      { key: "money", title: "Big added money", sub: `$${n.events_big_money_dollars.toLocaleString("en-US")} or more added.`, rows: money.rows,
        more: money.total > ROW_SIZE ? { href: finderHref({ added: n.events_big_money_dollars, sort: "money" }), label: `All ${money.total}` } : undefined },
      { key: "fresh", title: "Just added", rows: fresh.rows, more: fresh.total > ROW_SIZE ? { href: finderHref({ sort: "new" }), label: "All, newest first" } : undefined },
    ].filter((r) => r.rows.length > 0),
  };
}
