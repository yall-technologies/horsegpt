import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { OFFICE_COLUMNS, type Group, type Office } from "./club";
import { idList } from "./ids";

export type Next = { group_id: string; title: string; starts_at: string };

/** My clubs with their next meeting, and the groups I lead that have no office yet. */
export async function myClubs() {
  const [seen, led] = await Promise.all([idList("my_clubs_seen"), idList("my_led_clubs")]);
  const ids = [...new Set([...seen, ...led])], { sb } = await db();
  if (!ids.length) return { state: "ok" as const, clubs: [], toOpen: [], leadsAny: false };
  const [groups, offices, meetings] = await Promise.all([
    loadRows<Group>(sb.from("groups").select("id,name,slug").in("id", ids).order("name")),
    loadRows<Office>(sb.from("club_offices").select(OFFICE_COLUMNS).in("group_id", ids)),
    loadRows<Next>(sb.from("club_meetings").select("group_id,title,starts_at").in("group_id", ids).eq("called_off", false).gte("starts_at", new Date().toISOString()).order("starts_at")),
  ]);
  const officeOf = (id: string) => offices.rows.find((o) => o.group_id === id);
  const clubs = ids.filter(officeOf).map((id) => ({ id, name: groups.rows.find((g) => g.id === id)?.name ?? "Your club", leads: led.includes(id), next: meetings.rows.find((m) => m.group_id === id) ?? null }));
  const state = groups.state === "error" || offices.state === "error" ? ("error" as const) : ("ok" as const);
  return { state, clubs, toOpen: groups.rows.filter((g) => led.includes(g.id) && !officeOf(g.id)), leadsAny: led.length > 0 };
}
