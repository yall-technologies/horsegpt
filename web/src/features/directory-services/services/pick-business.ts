import "server-only";
import { searchBusinesses } from "@/lib/directory";
import { ask } from "../data/call";
import { placeText } from "../domain/words";
import type { Found } from "../domain/types";

export type Pick = { key: string; page: string | null; listing: string | null; name: string; where: string };
const SHOWN = 8;

/** Businesses whose name or work fits these words: ones that run their own page first, then public listings when they'd help. */
export async function pickBusiness(words: string, opts: { listings: boolean; kind?: string | null; state?: string | null }): Promise<Pick[]> {
  if (words.length < 2) return [];
  const [own, listed] = await Promise.all([
    ask<Found>("biz_find", { p: { q: words, kind: opts.kind ?? null, state: opts.state ?? null, limit: SHOWN } }),
    opts.listings ? searchBusinesses({ q: words, state: opts.state ?? null, openOnly: true, limit: SHOWN }).catch(() => ({ rows: [] })) : { rows: [] },
  ]);
  return [
    ...own.rows.map((r) => ({ key: r.id, page: r.id, listing: null, name: r.name, where: placeText(r) })),
    ...listed.rows.map((r) => ({ key: r.listing_id, page: null, listing: r.slug, name: r.name, where: placeText(r) })),
  ];
}
