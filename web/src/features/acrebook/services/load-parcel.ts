import "server-only";
import { todayIn } from "@/lib/care-dates";
import { landRights } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { openFiles } from "@core/data/keep-file";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { LIST } from "../config/limits";
import { landEstimate, rentTotals } from "../domain/land-money";
import { loadRules } from "./load-rules";
import { COLS, type LandDate, type Lease, type OnLand, type Parcel, type Photo, type RentRow, type Value } from "./rows";

/** One piece of land with its leases, rent, dates, values, photos and the hay fields on it. Null when it isn't there or isn't the member's to see. */
export async function loadParcel(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb }, tz, rules, rights] = await Promise.all([db(), getTz(), loadRules(), landRights()]);
  const today = todayIn(tz);
  const [parcel, leases, rents, dates, values, photos, fields] = await Promise.all([
    loadRows<Parcel>(sb.from("acrebook_parcels").select(COLS.parcel).eq("id", id).limit(1)),
    loadRows<Lease>(sb.from("acrebook_leases").select(COLS.lease).eq("parcel_id", id).order("status").order("starts_on", { ascending: false }).limit(LIST.leases)),
    loadRows<RentRow>(sb.from("acrebook_rents").select(COLS.rent).eq("parcel_id", id).order("due_on").limit(LIST.rents)),
    loadRows<LandDate>(sb.from("acrebook_dates").select(COLS.date).eq("parcel_id", id).order("due_on").limit(LIST.dates)),
    loadRows<Value>(sb.from("acrebook_values").select(COLS.value).eq("parcel_id", id).order("valued_on", { ascending: false }).limit(LIST.values)),
    loadRows<Photo>(sb.from("acrebook_photos").select(COLS.photo).eq("parcel_id", id).order("taken_on", { ascending: false, nullsFirst: false }).limit(LIST.photos)),
    loadRows<OnLand>(sb.from("hayfield_fields").select("id,name").eq("parcel_id", id).order("name").limit(LIST.fields)),
  ]);
  const p = parcel.rows[0];
  if (!p) return null;
  const urls = await openFiles(photos.rows.map((x) => x.file_path));
  return {
    p, today, rules, mayEdit: rights.may(p), mayMoney: rights.money(p), mine: p.owner_id === rights.me,
    leases: leases.rows, rents: rents.rows, dates: dates.rows, values: values.rows, fields: fields.rows,
    photos: photos.rows.map((x) => ({ ...x, url: urls.get(x.file_path) ?? null })),
    totals: rentTotals(rents.rows, today), estimate: landEstimate(values.rows, p.acres, today, rules.sales),
    failed: [leases, rents, dates, values, photos, fields].some((r) => r.state === "error"),
  };
}
export type OneParcel = NonNullable<Awaited<ReturnType<typeof loadParcel>>>;
