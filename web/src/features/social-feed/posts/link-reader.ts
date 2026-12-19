import "server-only";
import { createHash } from "node:crypto";
import { checkEndpoint } from "@core/net";
import { supabaseService } from "@core/supabase/service";
import { parseMeta } from "../domain/link-meta";
import { CAP_LINK_HOPS, CAP_LINK_HTML_BYTES, DAY_MS, HTTP_REDIRECT_FIRST, MS_PER_S } from "../config/caps";
import { socialLimits } from "../config/limits";
import { socialSwitch } from "../config/switches";

export const urlHash = (url: string) => createHash("sha256").update(url).digest("hex");

// Fetch one page's head, re-checking every redirect hop against the private-address block (https only).
async function fetchHead(url: string, waitMs: number): Promise<{ html: string; finalUrl: string } | null> {
  let next = url;
  for (let hop = 0; hop <= CAP_LINK_HOPS; hop++) {
    const ok = await checkEndpoint(next);
    if (!ok.ok) return null;
    const res = await fetch(ok.url, { redirect: "manual", signal: AbortSignal.timeout(waitMs), headers: { accept: "text/html" } }).catch(() => null);
    if (!res) return null;
    const loc = res.headers.get("location");
    if (res.status >= HTTP_REDIRECT_FIRST && res.status < 400 && loc) { next = new URL(loc, ok.url).toString(); continue; }
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html") || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < CAP_LINK_HTML_BYTES) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    return { html: new TextDecoder().decode(Buffer.concat(chunks).subarray(0, CAP_LINK_HTML_BYTES)), finalUrl: ok.url.toString() };
  }
  return null;
}

// SO-14 / S8: make sure each link has a fresh preview card. Runs after the post is saved, never holds it up.
// Off when Admin switches social_link_reader off. A site that can't be read gets an ok=false row (plain link).
export async function readLinkCards(urls: string[]): Promise<void> {
  if (!urls.length || !(await socialSwitch("social_link_reader"))) return;
  const svc = supabaseService();
  if (!svc) return;
  const L = await socialLimits();
  const fresh = new Date(Date.now() - L.social_link_card_days * DAY_MS).toISOString();
  const hashes = urls.map(urlHash);
  const { data } = await svc.from("link_cards").select("url_hash").in("url_hash", hashes).gte("fetched_at", fresh);
  const have = new Set(((data ?? []) as { url_hash: string }[]).map((r) => r.url_hash));
  for (const url of urls) {
    const hash = urlHash(url);
    if (have.has(hash)) continue;
    const page = await fetchHead(url, L.social_link_wait_seconds * MS_PER_S);
    const meta = page ? parseMeta(page.html, page.finalUrl) : null;
    await svc.from("link_cards").upsert({
      url_hash: hash, url, title: meta?.title ?? null, description: meta?.description ?? null, image_url: meta?.image ?? null,
      site: meta?.site ?? null, ok: Boolean(meta?.title), fetched_at: new Date().toISOString(),
    });
  }
}
