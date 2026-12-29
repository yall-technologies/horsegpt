import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@core/data/db";
import { isMissing } from "@core/data/safe";
import { findPlace } from "@/lib/weather";
import type { Kind, PriceMode } from "@/lib/market/core";
import { marketProblem } from "../domain/problems";

const AD_HELD = /HG_AD_(CHECK|MATCH|HIDDEN):/;
const heldWords = (m: string) => m.replace(/^.*?HG_AD_\w+:\s*/, "");

type Draft = {
  kind: Kind; title: string; price_cents: number | null; price_mode: PriceMode; city: string | null; state: string | null; details: Record<string, unknown>;
};

const townOf = (city: string | null, state: string | null) => [city, state].filter(Boolean).join(", ");

/** Saves every pasted ad as a draft in one insert. Unique towns are looked up together first. seller_id defaults to the signed-in member. */
export async function saveAdDrafts(drafts: Draft[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in to post an ad." };
  const towns = [...new Set(drafts.map((d) => townOf(d.city, d.state)).filter(Boolean))];
  const found = await Promise.all(towns.map(async (town) => [town, await findPlace(town).catch(() => null)] as const));
  const at = new Map(found);
  const rows = drafts.map((d) => {
    const town = townOf(d.city, d.state);
    const place = town ? at.get(town) : null;
    return {
      id: randomUUID(), kind: d.kind, status: "draft", title: d.title, description: null,
      price_cents: d.price_cents, price_mode: d.price_mode, animal_id: null, registry_horse_id: null, profile_id: null,
      breed: null, sex: null, color: null, foal_year: null, height_hands: null, disciplines: [], sire: null, dam: null,
      city: d.city, state: d.state, details: d.details, photos: [], video_url: null, share_records: false,
      lat: place?.lat ?? null, lng: place?.lon ?? null,
    };
  });
  const { error } = await sb.from("listings").insert(rows);
  if (!error) return { ok: true };
  if (AD_HELD.test(error.message ?? "")) return { ok: false, error: heldWords(error.message) };
  if (/photo|needs/i.test(error.message ?? "") && error.code !== "PGRST205") return { ok: false, error: "Add a title and at least one photo before the ad goes live." };
  const words = marketProblem(error.message);
  if (words) return { ok: false, error: words };
  const missing = isMissing(error);
  return { ok: false, error: missing ? "Posting ads isn't switched on yet. Nothing was lost." : "Posting ads didn't go through. Check your signal and try again." };
}
