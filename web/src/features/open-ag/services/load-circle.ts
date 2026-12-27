import "server-only";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { LIST } from "../config/limits";
import { COLS, type Circle, type Person, type Shared } from "./rows";

/** One circle with its people and what they shared. Null for anyone who isn't in it, an admin included. */
export async function loadCircle(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb, userId }, tz] = await Promise.all([db(), getTz()]);
  const [circle, people, shared] = await Promise.all([
    loadRows<Circle>(sb.from("open_ag_circles").select(COLS.circle).eq("id", id).limit(1)),
    loadRows<Person>(sb.rpc("ag_circle_names", { p_circle: id })),
    loadRows<Shared>(sb.from("open_ag_circle_items").select(COLS.shared).eq("circle_id", id).order("created_at", { ascending: false }).limit(LIST.shared)),
  ]);
  const c = circle.rows[0];
  if (!c || !people.rows.some((p) => p.user_id === userId)) return null;
  return {
    c, me: userId, runs: c.owner_user_id === userId, open: c.status === "active", today: todayIn(tz), people: people.rows, nameOf: new Map(people.rows.map((p) => [p.user_id, p.name])),
    shared: shared.rows.map((s) => ({ ...s, day: ymdIn(s.created_at, tz) })), failed: people.state === "error" || shared.state === "error",
  };
}
export type OneCircle = NonNullable<Awaited<ReturnType<typeof loadCircle>>>;
