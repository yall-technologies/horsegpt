import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { getPageState } from "@/lib/data/page-people";
import type { FileItem, HealthItem } from "@/lib/data/horses";
import { filtersFromAlert, newSince, findArgs, type Filters, type InquiryKind, type Point, type Kind, type LeadStatus, type ListingStatus } from "@/lib/market/core";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// Marketplace reads and writes (Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA, section B). Reads return { rows, state }:
// "missing" when the backend piece isn't there yet (screens show "isn't switched on yet"), "error" when it
// failed. Writes return { ok, data } or { ok: false, error, missing }. No money for horse sales moves here.
//   Tables (schema horsegpt): listings, listing_saves, listing_alerts, listing_inquiries, seller_reviews,
//     listing_feature_orders, sales_leads (barn care; listing_ref = listing id).
//   Functions: market_find, market_listing, listing_contact, my_listing_inquiries, feature_listing_start.
//   Storage: private bucket `listings`, photos at <user id>/<listing id>/<n>-<file name>.

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean; held?: boolean };
// The database's own refusals about an ad's photos, in words for the seller.
const AD_HELD = /HG_AD_(CHECK|MATCH):/;
const AD_MATCH = /HG_AD_MATCH:/;
const heldWords = (m: string) => m.replace(/^.*?HG_AD_\w+:\s*/, "");
type PgError = { code?: string; message?: string } | null | undefined;
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
function fail<T>(e: PgError, what: string): Result<T> {
  const missing = isMissing(e ?? null);
  const own = e?.code === "P0001" && e.message ? e.message.replace(/^HG_\w+:?\s*/, "") : null;
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet. Nothing was lost.` : own || `${what} didn't go through. Check your signal and try again.` };
}

export const BUCKET = "listings";

export type Photo = { path: string; alt?: string | null; url?: string | null };

export type Card = {
  id: string; kind: Kind; title: string; price_cents: number | null; price_mode: string | null; breed: string | null; sex: string | null;
  color: string | null; foal_year: number | null; city: string | null; state: string | null; photo_path: string | null; featured: boolean;
  saved: boolean; seller_label: string; created_at: string; total_count: number; photo_url?: string | null;
  category?: string | null; was_cents?: number | null; sold_at?: string | null; has_video?: boolean; shares_records?: boolean; miles?: number | null;
};

export type Listing = {
  id: string; seller_id: string | null; profile_id: string | null; kind: Kind; status: ListingStatus; title: string; description: string | null;
  price_cents: number | null; price_mode: string | null; animal_id: string | null; registry_horse_id: string | null; breed: string | null;
  sex: string | null; color: string | null; foal_year: number | null; height_hands: number | null; disciplines: string[]; sire: string | null;
  dam: string | null; city: string | null; state: string | null; details: Record<string, unknown>; photos: Photo[]; video_url: string | null;
  share_records: boolean; featured_until: string | null; views: number; expires_at: string | null; created_at: string; updated_at: string | null;
  // market_listing extras
  seller_label?: string; seller_profile_slug?: string | null; seller_rating?: number | null; seller_reviews?: number; is_mine?: boolean; saved?: boolean;
  lot_id?: string | null; current_cents?: number | null; ends_at?: string | null; reserve_met?: boolean | null;
};

const fixCard = (c: Card): Card => ({ ...c, featured: Boolean(c.featured), saved: Boolean(c.saved), total_count: Number(c.total_count ?? 0),
  price_cents: c.price_cents == null ? null : Number(c.price_cents), seller_label: c.seller_label || "A member" });
export const fixListing = (l: Listing): Listing => ({
  ...l, photos: Array.isArray(l.photos) ? l.photos.filter((p) => p && typeof p.path === "string") : [], disciplines: Array.isArray(l.disciplines) ? l.disciplines : [],
  details: l.details && typeof l.details === "object" ? l.details : {}, views: Number(l.views ?? 0), share_records: Boolean(l.share_records),
  price_cents: l.price_cents == null ? null : Number(l.price_cents), seller_reviews: Number(l.seller_reviews ?? 0),
  seller_rating: l.seller_rating == null ? null : Number(l.seller_rating), is_mine: Boolean(l.is_mine), saved: Boolean(l.saved),
});

async function me() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  return { sb, uid: data.user?.id ?? null };
}

// Signed links (10 minutes) for photos in the private bucket.
export async function signPaths(paths: string[]): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return new Map();
  try {
    const sb = await supabaseServer();
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(list, 600);
    return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
  } catch {
    return new Map();
  }
}

// ---------- Browse ----------

export async function searchListings(f: Filters, limit?: number, point?: Point | null): Promise<Loaded<Card>> {
  const sb = await supabaseServer();
  const r = await loadRows<Card>(sb.rpc("market_find", findArgs(f, limit, point)));
  const rows = r.rows.map(fixCard);
  const urls = await signPaths(rows.map((c) => c.photo_path ?? ""));
  return { ...r, rows: rows.map((c) => ({ ...c, photo_url: c.photo_path ? urls.get(c.photo_path) ?? null : null })) };
}

export async function getListing(id: string): Promise<{ listing: Listing | null; state: Loaded<Listing>["state"] }> {
  const sb = await supabaseServer();
  const r = await loadRows<Listing>(sb.rpc("market_listing", { p_id: id }));
  const raw = r.rows[0];
  if (!raw) return { listing: null, state: r.state };
  const l = fixListing(raw);
  const urls = await signPaths(l.photos.map((p) => p.path));
  l.photos = l.photos.map((p) => ({ ...p, url: urls.get(p.path) ?? null }));
  return { listing: l, state: r.state };
}

// The seller's own copy (any status), for editing.
export async function getMyListing(id: string): Promise<{ listing: Listing | null; state: Loaded<Listing>["state"] }> {
  const { sb, uid } = await me();
  if (!uid) return { listing: null, state: "ok" };
  const r = await loadRows<Listing>(sb.from("listings").select("*").eq("id", id).eq("seller_id", uid).limit(1));
  const raw = r.rows[0];
  if (!raw) return { listing: null, state: r.state };
  const l = fixListing(raw);
  const urls = await signPaths(l.photos.map((p) => p.path));
  l.photos = l.photos.map((p) => ({ ...p, url: urls.get(p.path) ?? null }));
  return { listing: l, state: r.state };
}

// Is the seller's farm or business page claimed (verified owner)?
export async function sellerVerified(slug: string | null | undefined): Promise<boolean> {
  if (!slug) return false;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id").eq("slug", slug).limit(1);
  const id = (data?.[0] as { id?: string } | undefined)?.id;
  if (!id) return false;
  const st = await getPageState({ kind: "profile", ref: id });
  return st.load === "ok" && Boolean(st.state.claimed) && !st.state.frozen;
}

// Health, vet and X-ray records the seller chose to share with buyers (horsegpt.listing_shared_records: titles,
// kinds and dates only, and only while the ad is live with share_records on).
type SharedRow = { section: "health" | "file"; id: string; kind: string | null; title: string; on_date: string | null };
export async function sharedRecords(l: Listing): Promise<{ health: HealthItem[]; files: FileItem[]; state: Loaded<HealthItem>["state"] }> {
  if (!l.share_records || !l.animal_id) return { health: [], files: [], state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<SharedRow>(sb.rpc("listing_shared_records", { p_listing: l.id }));
  const health = r.rows.filter((x) => x.section === "health").slice(0, 30)
    .map((x) => ({ id: x.id, kind: x.kind ?? "record", title: x.title, done_on: x.on_date, due_on: null }));
  const files = r.rows.filter((x) => x.section === "file").slice(0, 30)
    .map((x) => ({ id: x.id, kind: x.kind, title: x.title, added_at: x.on_date ?? "" }));
  return { health, files, state: r.state };
}

// ---------- Saving ----------

export async function setSaved(listingId: string, on: boolean): Promise<Result<boolean>> {
  const { sb, uid } = await me();
  if (!uid) return { ok: false, error: "Sign in to save ads." };
  const { error } = on
    ? await sb.from("listing_saves").insert({ listing_id: listingId })
    : await sb.from("listing_saves").delete().eq("user_id", uid).eq("listing_id", listingId);
  if (error?.code === "23505") return ok(on); // already saved
  return error ? fail(error, "Saving ads") : ok(on);
}

export type SavedAd = { listing_id: string; created_at: string; listing: Card | null };
export async function mySaves(): Promise<Loaded<SavedAd>> {
  const { sb, uid } = await me();
  if (!uid) return { rows: [], state: "ok" };
  const s = await loadRows<{ listing_id: string; created_at: string }>(sb.from("listing_saves").select("listing_id,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(100));
  if (s.state !== "ok" || !s.rows.length) return { rows: [], state: s.state };
  const l = await loadRows<Listing>(sb.from("listings")
    .select("id,kind,title,price_cents,price_mode,breed,sex,color,foal_year,city,state,photos,featured_until,status,created_at")
    .in("id", s.rows.map((r) => r.listing_id)));
  const byId = new Map(l.rows.map((x) => [x.id, fixListing(x)]));
  const urls = await signPaths(l.rows.map((x) => fixListing(x).photos[0]?.path ?? ""));
  return {
    state: l.state,
    rows: s.rows.map((r) => {
      const x = byId.get(r.listing_id);
      const live = x && x.status === "active";
      const photo = x?.photos[0]?.path ?? null;
      return { ...r, listing: x && live ? { id: x.id, kind: x.kind, title: x.title, price_cents: x.price_cents, price_mode: x.price_mode, breed: x.breed, sex: x.sex,
        color: x.color, foal_year: x.foal_year, city: x.city, state: x.state, photo_path: photo, photo_url: photo ? urls.get(photo) ?? null : null,
        featured: Boolean(x.featured_until && Date.parse(x.featured_until) > Date.now()), saved: true, seller_label: "", created_at: x.created_at, total_count: 0 } : null };
    }),
  };
}

// ---------- Saved searches (buyer matching) ----------

export type Alert = { id: string; label: string; filters: Record<string, unknown>; created_at: string; last_matched_at: string | null };
export type AlertWithCount = Alert & { newCount: number; state: Loaded<Card>["state"] };

export async function myAlerts(): Promise<Loaded<Alert>> {
  const { sb, uid } = await me();
  if (!uid) return { rows: [], state: "ok" };
  return loadRows<Alert>(sb.from("listing_alerts").select("id,label,filters,created_at,last_matched_at").eq("owner_id", uid).order("created_at", { ascending: false }).limit(20));
}

export async function alertsWithCounts(alerts: Alert[]): Promise<AlertWithCount[]> {
  return Promise.all(alerts.map(async (a) => {
    const r = await searchListings({ ...filtersFromAlert(a.filters), sort: "new", page: 1 }, 50);
    return { ...a, newCount: newSince(r.rows, a.last_matched_at ?? a.created_at).length, state: r.state };
  }));
}

// Ads that match the member's saved searches, newest first, for "Matches for you".
export async function matchesForYou(alerts: Alert[], max = 8): Promise<Card[]> {
  const seen = new Set<string>();
  const out: Card[] = [];
  for (const a of alerts.slice(0, 3)) {
    const r = await searchListings({ ...filtersFromAlert(a.filters), sort: "new", page: 1 }, max);
    for (const c of r.rows) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  return out.sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, max);
}

export async function addAlert(label: string, filters: Record<string, unknown>): Promise<Result<string>> {
  const { sb, uid } = await me();
  if (!uid) return { ok: false, error: "Sign in to save searches." };
  const { data, error } = await sb.from("listing_alerts").insert({ label, filters }).select("id").single();
  return error ? fail(error, "Saved searches") : ok((data as { id: string }).id);
}

export async function removeAlert(id: string): Promise<Result<null>> {
  const { sb, uid } = await me();
  const { error } = await sb.from("listing_alerts").delete().eq("id", id).eq("owner_id", uid ?? "");
  return error ? fail(error, "Saved searches") : ok(null);
}

export async function markAlertSeen(id: string) {
  const { sb, uid } = await me();
  if (!uid) return;
  await sb.from("listing_alerts").update({ last_matched_at: new Date().toISOString() }).eq("id", id).eq("owner_id", uid);
}

// ---------- Contact the seller ----------

export async function contactSeller(listingId: string, kind: InquiryKind, body: string, offerCents: number | null): Promise<Result<{ inquiryId: string; threadId: string | null }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("listing_contact", { p_listing: listingId, p_kind: kind, p_body: body, p_offer_cents: offerCents });
  if (error) {
    if (/own listing|HG_OWN/i.test(error.message ?? "")) return { ok: false, error: "This is your own ad, so there's no one to message." };
    if (/block/i.test(error.message ?? "")) return { ok: false, error: "You can't message this seller." };
    if (/limit|HG_RATE/i.test(error.message ?? "")) return { ok: false, error: "You've sent a lot of messages today. Try again tomorrow." };
    return fail(error, "Messages to sellers");
  }
  const inquiryId = String(Array.isArray(data) ? data[0] : data);
  const { data: inq } = await sb.from("listing_inquiries").select("dm_thread_id").eq("id", inquiryId).limit(1);
  return ok({ inquiryId, threadId: ((inq?.[0] as { dm_thread_id?: string | null } | undefined)?.dm_thread_id) ?? null });
}

export type MyInquiry = { id: string; listing_id: string; kind: InquiryKind; created_at: string; dm_thread_id: string | null };
// What this member already asked about an ad (so the page can link to the conversation).
export async function myInquiriesFor(listingIds: string[]): Promise<Loaded<MyInquiry>> {
  const { sb, uid } = await me();
  if (!uid || !listingIds.length) return { rows: [], state: "ok" };
  return loadRows<MyInquiry>(sb.from("listing_inquiries").select("id,listing_id,kind,created_at,dm_thread_id").eq("buyer_id", uid).in("listing_id", listingIds).order("created_at", { ascending: false }).limit(50));
}

// ---------- Seller side: my ads, leads, featuring ----------

export type MyAd = Pick<Listing, "id" | "kind" | "status" | "title" | "price_cents" | "price_mode" | "views" | "featured_until" | "expires_at" | "created_at" | "photos"> & { photo_url?: string | null };
export async function myListings(): Promise<Loaded<MyAd>> {
  const { sb, uid } = await me();
  if (!uid) return { rows: [], state: "ok" };
  const r = await loadRows<MyAd>(sb.from("listings").select("id,kind,status,title,price_cents,price_mode,views,featured_until,expires_at,created_at,photos")
    .eq("seller_id", uid).order("created_at", { ascending: false }).limit(100));
  const rows = r.rows.map((x) => ({ ...x, photos: Array.isArray(x.photos) ? x.photos : [], views: Number(x.views ?? 0) }));
  const urls = await signPaths(rows.map((x) => x.photos[0]?.path ?? ""));
  return { ...r, rows: rows.map((x) => ({ ...x, photo_url: x.photos[0] ? urls.get(x.photos[0].path) ?? null : null })) };
}

export type Lead = {
  id: string; listing_id: string; listing_title: string; kind: InquiryKind; body: string; offer_cents: number | null; status: string;
  dm_thread_id: string | null; created_at: string; buyer_label: string; lead_id?: string | null; lead_status?: LeadStatus | null;
};
export async function myLeads(): Promise<Loaded<Lead>> {
  const sb = await supabaseServer();
  const r = await loadRows<Lead>(sb.rpc("my_listing_inquiries"));
  return { ...r, rows: r.rows.map((l) => ({ ...l, offer_cents: l.offer_cents == null ? null : Number(l.offer_cents), buyer_label: l.buyer_label || "A buyer", lead_status: l.lead_status ?? "new" })) };
}

export async function setLeadStatus(leadId: string, status: LeadStatus): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("sales_leads").update({ status, updated_at: new Date().toISOString() }).eq("id", leadId);
  return error ? fail(error, "Updating leads") : ok(null);
}

export async function setListingStatus(id: string, status: ListingStatus): Promise<Result<null>> {
  const { sb, uid } = await me();
  const { error } = await sb.from("listings").update({ status }).eq("id", id).eq("seller_id", uid ?? "");
  if (error && AD_HELD.test(error.message ?? "")) return { ok: false, error: heldWords(error.message), held: AD_MATCH.test(error.message) };
  if (error && /photo|title/i.test(error.message ?? "")) return { ok: false, error: "Add a title and at least one photo before the ad goes live." };
  return error ? fail(error, "Updating ads") : ok(null);
}

// Starts a featured-ad order, then asks the billing edge function for a Stripe test checkout page.
export async function startFeature(listingId: string, days: 7 | 30): Promise<Result<{ orderId: string; url: string | null; free?: boolean }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feature_listing_start", { p_listing: listingId, p_days: days });
  if (error) return fail(error, "Featured ads");
  const orderId = String(Array.isArray(data) ? data[0] : data);
  // Free while featured ads cost nothing (Kinnon's pick): the order is already paid, no checkout page.
  const { data: o } = await sb.from("listing_feature_orders").select("status").eq("id", orderId).maybeSingle();
  if ((o as { status?: string } | null)?.status === "paid") return ok({ orderId, url: null, free: true });
  try {
    const res = await sb.functions.invoke("stripe-checkout", { body: { action: "featured_ad", kind: "featured_ad", order_id: orderId, listing_id: listingId, days } });
    const url = (res.data as { url?: string } | null)?.url ?? null;
    return ok({ orderId, url: url && /^(https:\/\/|\/)/.test(url) ? url : null });
  } catch {
    return ok({ orderId, url: null });
  }
}

// ---------- Posting ----------

export type MyHorseFull = { id: string; name: string; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null };
export async function myHorsesForAd(): Promise<Loaded<MyHorseFull>> {
  const { sb, uid } = await me();
  if (!uid) return { rows: [], state: "ok" };
  return loadRows<MyHorseFull>(sb.from("animals").select("id,name,breed,sex,color,foal_year,sire,dam,registry_ref").eq("owner_id", uid).is("hidden_at", null).order("name").limit(200));
}

export type ListingRow = Omit<Listing, "seller_id" | "views" | "featured_until" | "expires_at" | "created_at" | "updated_at" | "seller_label" | "seller_profile_slug" |
  "seller_rating" | "seller_reviews" | "is_mine" | "saved" | "lot_id" | "current_cents" | "ends_at" | "reserve_met">;

export async function saveListing(row: ListingRow, isNew: boolean): Promise<Result<string>> {
  const { sb, uid } = await me();
  if (!uid) return { ok: false, error: "Sign in to post an ad." };
  // A new ad is made with the id the form picked (its photos are filed under it); an edit never writes the id.
  const { id: _id, ...rest } = row;
  const clean = { ...rest, photos: row.photos.map(({ path, alt }) => ({ path, alt: alt ?? null })) };
  const { error } = isNew ? await sb.from("listings").insert({ id: row.id, ...clean }) : await sb.from("listings").update(clean).eq("id", row.id).eq("seller_id", uid);
  if (error && AD_HELD.test(error.message ?? "")) return { ok: false, error: heldWords(error.message), held: AD_MATCH.test(error.message) };
  if (error && /photo|needs/i.test(error.message ?? "") && error.code !== "PGRST205") return { ok: false, error: "Add a title and at least one photo before the ad goes live." };
  return error ? fail(error, "Posting ads") : ok(row.id);
}

export async function myProfiles(): Promise<{ id: string; name: string }[]> {
  const { sb, uid } = await me();
  if (!uid) return [];
  const { data } = await sb.from("profiles").select("id,name,kind").eq("owner_id", uid).in("kind", ["farm", "business", "trainer"]).limit(20);
  return ((data ?? []) as { id: string; name: string }[]).map(({ id, name }) => ({ id, name }));
}

// ---------- Seller reviews ----------

export type Review = { id: string; seller_id: string; listing_id: string | null; rating: number; body: string | null; reply: string | null; created_at: string; reviewer_id?: string };
export async function sellerReviews(sellerId: string): Promise<Loaded<Review>> {
  const sb = await supabaseServer();
  const r = await loadRows<Review>(sb.from("seller_reviews").select("id,seller_id,listing_id,rating,body,reply,created_at,reviewer_id").eq("seller_id", sellerId).order("created_at", { ascending: false }).limit(100));
  return { ...r, rows: r.rows.map((x) => ({ ...x, rating: Math.max(1, Math.min(5, Number(x.rating) || 1)) })) };
}

export type SellerAd = Pick<Listing, "id" | "title" | "kind" | "price_cents" | "price_mode" | "profile_id" | "status" | "photos">;
export async function sellerAds(sellerId: string): Promise<Loaded<SellerAd>> {
  const sb = await supabaseServer();
  return loadRows<SellerAd>(sb.from("listings").select("id,title,kind,price_cents,price_mode,profile_id,status,photos").eq("seller_id", sellerId).eq("status", "active").order("created_at", { ascending: false }).limit(30));
}

export async function profileName(id: string | null | undefined): Promise<{ name: string; slug: string } | null> {
  if (!id) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("name,slug").eq("id", id).limit(1);
  return (data?.[0] as { name: string; slug: string } | undefined) ?? null;
}

export async function addReview(sellerId: string, listingId: string, rating: number, body: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("seller_reviews").insert({ seller_id: sellerId, listing_id: listingId, rating, body: body || null });
  if (error?.code === "23505") return { ok: false, error: "You already reviewed this seller for that ad." };
  if (error && (error.code === "42501" || /row-level|policy/i.test(error.message ?? ""))) return { ok: false, error: "You can review a seller after you've contacted them about one of their ads." };
  return error ? fail(error, "Reviews") : ok(null);
}

export async function replyToReview(id: string, reply: string): Promise<Result<null>> {
  const { sb, uid } = await me();
  const { error } = await sb.from("seller_reviews").update({ reply }).eq("id", id).eq("seller_id", uid ?? "");
  return error ? fail(error, "Replies") : ok(null);
}

export async function signedInId() {
  return (await me()).uid;
}
