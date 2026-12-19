import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { extractUrls } from "../domain/link-meta";
import { socialLimits } from "../config/limits";
import { urlHash } from "../posts/link-reader";

export type LinkCard = { url: string; title: string; description: string | null; image_url: string | null; site: string | null };

// Attach saved preview cards (link_cards) to posts, one query for the whole page. A link without a card stays plain.
export async function withCards<T extends { body: string }>(posts: T[]): Promise<(T & { cards: LinkCard[] })[]> {
  const L = await socialLimits();
  const urls = posts.map((p) => extractUrls(p.body, L.social_link_cards_per_post));
  const all = [...new Set(urls.flat())];
  if (!all.length) return posts.map((p) => ({ ...p, cards: [] }));
  const sb = await supabaseServer();
  const { data } = await sb.from("link_cards").select("url,title,description,image_url,site").eq("ok", true).in("url_hash", all.map(urlHash));
  const byUrl = new Map(((data ?? []) as LinkCard[]).filter((c) => c.title).map((c) => [c.url, c]));
  return posts.map((p, i) => ({ ...p, cards: (urls[i] ?? []).map((u) => byUrl.get(u)).filter((c): c is LinkCard => Boolean(c)) }));
}
