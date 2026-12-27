import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { loadRules } from "./load-rules";
import { COLS, type LandDate, type Lease, type Parcel, type RentRow } from "./rows";

export type Soon = { id: string; parcel: string; on: string; words: string; cents: number | null };
/** The land, and every rent, tax and renewal date from the late ones to the days Admin looks ahead. */
export async function loadHome() {
  const [{ sb, userId }, tz, rules, mine] = await Promise.all([db(), getTz(), loadRules(), mineOnly()]);
  if (!userId) return null;
  const today = todayIn(tz), until = addDays(today, rules.soonDays);
  const [parcels, rents, dates, leases] = await Promise.all([
    loadRows<Parcel>(sb.from("acrebook_parcels").select(COLS.parcel).or(mine).order("parcel_label").limit(LIST.parcels)),
    loadRows<RentRow>(sb.from("acrebook_rents").select(COLS.rent).is("paid_on", null).lte("due_on", until).order("due_on").limit(LIST.soon)),
    loadRows<LandDate>(sb.from("acrebook_dates").select(COLS.date).is("done_at", null).lte("due_on", until).order("due_on").limit(LIST.soon)),
    loadRows<Lease>(sb.from("acrebook_leases").select(COLS.lease).eq("status", "active").is("renew_done_at", null).not("renew_by", "is", null).lte("renew_by", until).order("renew_by").limit(LIST.soon)),
  ]);
  const soon: Soon[] = [
    ...rents.rows.map((r) => ({ id: r.id, parcel: r.parcel_id, on: r.due_on, words: r.label, cents: r.amount_cents })),
    ...dates.rows.map((d) => ({ id: d.id, parcel: d.parcel_id, on: d.due_on, words: d.title, cents: d.amount_cents })),
    ...leases.rows.map((l) => ({ id: l.id, parcel: l.parcel_id, on: l.renew_by ?? today, words: `Lease with ${l.other_name} ends soon`, cents: null })),
  ].sort((a, b) => a.on.localeCompare(b.on));
  return { today, rules, parcels: parcels.rows.filter((p) => p.status === "active"), archived: parcels.rows.filter((p) => p.status !== "active"), soon,
    failed: [parcels, rents, dates, leases].some((r) => r.state === "error") };
}
export type Home = NonNullable<Awaited<ReturnType<typeof loadHome>>>;
