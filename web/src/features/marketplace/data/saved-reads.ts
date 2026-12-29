import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { fixListing, signPaths, type Alert, type Card, type Listing } from "@/lib/data/market";
import { filtersFromAlert, findArgs, pointFromAlert } from "@/lib/market/core";

// What the Saved screen reads: the member's saved ads (with their note and any special price) and saved searches.

const SAVED_SHOWN = 100;
export const COUNT_UP_TO = 50;

export type AlertWithCount = Alert & { newCount: number; state: Loaded<Card>["state"] };
export async function alertsWithCounts(alerts: Alert[]): Promise<AlertWithCount[]> {
  if (!alerts.length) return [];
  const { sb } = await db();
  const payload = alerts.map((a) => ({
    filters: findArgs({ ...filtersFromAlert(a.filters), sort: "new", page: 1 }, COUNT_UP_TO, pointFromAlert(a.filters)).p,
    since: a.last_matched_at ?? a.created_at,
  }));
  const r = await loadRows<{ idx: number; new_count: number }>(sb.rpc("market_alert_counts", { p_alerts: payload }));
  const byIdx = new Map(r.rows.map((row) => [Number(row.idx), Number(row.new_count)]));
  return alerts.map((a, i) => ({ ...a, newCount: byIdx.get(i) ?? 0, state: r.state }));
}

type Save = { listing_id: string; created_at: string; note: string | null };
type Special = { id: string; listing_id: string; amount_cents: number; expires_at: string };
type Row = Listing & { drop_from_cents: number | null };
export type SavedAd = Save & { special: Special | null; listing: Card | null; full: Listing | null };

export async function savedAds(): Promise<Loaded<SavedAd>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const s = await loadRows<Save>(sb.from("listing_saves").select("listing_id,created_at,note").eq("user_id", userId).order("created_at", { ascending: false }).limit(SAVED_SHOWN));
  if (s.state !== "ok" || !s.rows.length) return { rows: [], state: s.state };
  const ids = s.rows.map((r) => r.listing_id);
  const [l, specials] = await Promise.all([
    loadRows<Row>(sb.from("listings")
      .select("id,kind,title,price_cents,price_mode,breed,sex,color,foal_year,height_hands,disciplines,sire,dam,city,state,photos,details,video_url,share_records,drop_from_cents,featured_until,status,created_at")
      .in("id", ids)),
    // Row rules show a special price only to someone who saved the ad before the seller offered it.
    loadRows<Special>(sb.from("market_saver_prices").select("id,listing_id,amount_cents,expires_at").in("listing_id", ids).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })),
  ]);
  const byId = new Map(l.rows.map((x) => [x.id, { ...fixListing(x), drop_from_cents: x.drop_from_cents == null ? null : Number(x.drop_from_cents) }]));
  const urls = await signPaths([...byId.values()].map((x) => x.photos[0]?.path ?? ""));
  return {
    state: l.state,
    rows: s.rows.map((r) => {
      const x = byId.get(r.listing_id);
      if (!x || x.status !== "active") return { ...r, special: null, listing: null, full: null };
      const photo = x.photos[0]?.path ?? null;
      const special = specials.rows.find((p) => p.listing_id === x.id) ?? null;
      return {
        ...r, full: x, special: special && { ...special, amount_cents: Number(special.amount_cents) },
        listing: {
          id: x.id, kind: x.kind, title: x.title, price_cents: x.price_cents, price_mode: x.price_mode, breed: x.breed, sex: x.sex, color: x.color,
          foal_year: x.foal_year, city: x.city, state: x.state, photo_path: photo, photo_url: photo ? urls.get(photo) ?? null : null,
          featured: Boolean(x.featured_until && Date.parse(x.featured_until) > Date.now()), saved: true, seller_label: "", created_at: x.created_at, total_count: 0,
          category: typeof x.details.category === "string" ? x.details.category : null, was_cents: x.drop_from_cents, has_video: Boolean(x.video_url),
        },
      };
    }),
  };
}
