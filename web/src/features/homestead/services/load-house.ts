import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/care-dates";
import { memberNames } from "@/lib/data/member-names";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { COLS, type Person } from "./rows";

type Place = { id: string; owner_id: string; place_label: string; status: string };
/** The member's households and the one being looked at: its people, who the member is in it, and any household that asked them to join. */
export const loadHouse = cache(async (asked: string | null) => {
  const [{ sb, userId }, tz] = await Promise.all([db(), getTz()]);
  if (!userId) return null;
  const mine = await loadRows<Person>(sb.from("homestead_people").select(COLS.person).eq("user_id", userId).neq("status", "left").order("created_at").limit(LIST.homes));
  const inside = mine.rows.filter((p) => p.status === "in").map((p) => p.place_id), asks = mine.rows.filter((p) => p.status === "asked");
  const seen = inside.length ? await loadRows<Place>(sb.from("homestead_places").select("id,owner_id,place_label,status").in("id", inside).order("created_at").limit(LIST.homes)) : { rows: [], state: "ok" as const };
  const places = { ...seen, rows: seen.rows.filter((p) => p.status === "active") };
  // The database shuts a household to someone under 18, and to the adults with them, while their linked parent isn't in it.
  const shut = seen.state === "ok" ? mine.rows.filter((p) => p.status === "in" && !seen.rows.some((x) => x.id === p.place_id)) : [];
  const here = places.rows.find((p) => p.id === asked) ?? places.rows[0] ?? null;
  const [people, askNames] = await Promise.all([
    here ? loadRows<Person>(sb.from("homestead_people").select(COLS.person).eq("place_id", here.id).neq("status", "left").order("created_at").limit(LIST.people)) : { rows: [], state: "ok" as const },
    memberNames(asks.map((a) => a.owner_id)),
  ]);
  const self = mine.rows.find((p) => p.place_id === here?.id);
  return {
    me: userId, tz, today: todayIn(tz), here, others: places.rows.filter((p) => p.id !== here?.id), self: self ?? null, adult: self?.role === "adult", owns: here?.owner_id === userId,
    people: people.rows.filter((p) => p.status === "in"), waiting: people.rows.filter((p) => p.status === "asked"), nameOf: new Map(people.rows.map((p) => [p.id, p.name])),
    shut: shut.map((p) => p.id), asks: asks.map((a) => ({ id: a.id, from: askNames.get(a.owner_id) ?? "A member" })), failed: [mine, places, people].some((r) => r.state === "error"),
  };
});
type Loaded = NonNullable<Awaited<ReturnType<typeof loadHouse>>>;
export type House = Loaded & { here: Place };
