import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { signPaths } from "@/lib/data/market";

type Print = { listing_id: string; path: string; matched_listing_id: string; created_at: string };
type Ad = { id: string; title: string; seller_id: string; created_at: string; photos: { path: string }[] };
export type MatchedAd = { id: string; title: string; posted: string; seller: string; sellerNo: number | null; photos: string[] };
export type PhotoMatch = { since: string; waiting: MatchedAd; others: MatchedAd[] };

/** Ads held because a photo is already in another member's ad, oldest first, each beside the ad it matched. Admins only, by the database. */
export async function listPhotoMatches(): Promise<Loaded<PhotoMatch>> {
  const sb = await supabaseServer();
  const prints = await loadRows<Print>(sb.from("listing_photo_hashes").select("listing_id, path, matched_listing_id, created_at").eq("review", "waiting").order("created_at"));
  const ids = [...new Set(prints.rows.flatMap((p) => [p.listing_id, p.matched_listing_id]))];
  if (!ids.length) return { ...prints, rows: [] };
  const ads = await loadRows<Ad>(sb.from("listings").select("id, title, seller_id, created_at, photos").in("id", ids));
  const urls = await signPaths([...prints.rows.map((p) => p.path), ...ads.rows.flatMap((a) => a.photos.map((p) => p.path))]);
  const cards = new Map(await Promise.all([...new Set(ads.rows.map((a) => a.seller_id))].map(async (id) =>
    [id, (await loadRows<{ display_name: string; member_no: number }>(sb.rpc("member_card", { p_user: id }))).rows[0]] as const)));
  const show = (id: string, paths?: string[]): MatchedAd[] => ads.rows.filter((a) => a.id === id).map((a) => ({
    id, title: a.title, posted: a.created_at, seller: cards.get(a.seller_id)?.display_name ?? "A member", sellerNo: cards.get(a.seller_id)?.member_no ?? null,
    photos: (paths ?? a.photos.map((p) => p.path)).flatMap((p) => urls.get(p) ?? []),
  }));
  const rows = [...new Set(prints.rows.map((p) => p.listing_id))].flatMap((id) => {
    const held = prints.rows.filter((p) => p.listing_id === id);
    return show(id, held.map((p) => p.path)).map((waiting) => ({
      since: held[0]?.created_at ?? waiting.posted, waiting, others: [...new Set(held.map((p) => p.matched_listing_id))].flatMap((o) => show(o)),
    }));
  });
  return { ...prints, state: ads.state === "ok" ? prints.state : ads.state, rows };
}
