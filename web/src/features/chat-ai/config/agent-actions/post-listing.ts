import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { db } from "@core/data/db";
import { type Horse } from "@/lib/data/care";
import { saveListing, setListingStatus } from "@/lib/data/market";
import { KINDS as AD_KINDS, priceToCents, priceModesFor, type Kind as AdKind } from "@/lib/market/core";
import { opt, horseFor, isErr, money, deleteRow } from "./kit";
import { define } from "./types";

const BARE_3 = 3;
const BARE_20 = 20;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_5000 = 5000;
const BARE_10_000_000 = 10_000_000;
export const postListingAction = define({
  key: "post_listing", label: "Post a marketplace ad", area: "marketplace", risk: "confirm", reach: "public",
  describe: `Write and post a marketplace ad for the member (it goes public, so they must confirm). kind is one of: ${AD_KINDS.join(", ")}. price_mode: fixed, obo, call, free, adoption_fee, auction (as fits the kind). Horse ads need a photo: if there is none the ad is saved as a draft and the member adds photos.`,
  input: z.object({
    kind: z.enum(AD_KINDS), title: z.string().trim().min(BARE_3).max(BARE_120), description: opt(BARE_5000),
    price: z.number().min(0).max(BARE_10_000_000).optional().describe("Dollars"), price_mode: z.string().max(BARE_20).optional(),
    state: z.string().length(2).describe("Two-letter US state"), city: opt(BARE_60), horse: opt(BARE_120).describe("For a horse ad: one of the member's horses"),
  }),
  preview: async (a) => `Post "${a.title}"${a.price != null ? ` for ${money(Math.round(a.price * 100))}` : ""} on the marketplace`,
  run: async (a) => {
    const { userId } = await db();
    if (!userId) return { ok: false, error: "Sign in again." };
    const kind = a.kind as AdKind;
    const modes = priceModesFor(kind) as readonly string[];
    const mode = a.price_mode && modes.includes(a.price_mode) ? a.price_mode : a.price != null && modes.includes("fixed") ? "fixed" : modes.includes("call") ? "call" : modes[0] ?? "call";
    const isHorse = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"].includes(kind);
    const h = isHorse ? await horseFor(a.horse) : null;
    if (isErr(h)) return { ok: false, error: h.error };
    const id = randomUUID();
    const row = {
      id, kind, status: "active" as const, title: a.title, description: a.description || null,
      price_cents: mode === "call" || mode === "free" ? null : priceToCents(String(a.price ?? "")), price_mode: mode,
      animal_id: h?.id ?? null, registry_horse_id: null, profile_id: null,
      breed: isHorse ? h?.breed ?? null : null, sex: isHorse ? h?.sex ?? null : null, color: isHorse ? h?.color ?? null : null,
      foal_year: isHorse ? h?.foalYear ?? null : null, height_hands: null, disciplines: [], sire: null, dam: null,
      city: a.city || null, state: a.state.toUpperCase(), details: {}, photos: [], video_url: null, share_records: false,
    };
    let r = await saveListing(row, true);
    let draft = false;
    if (!r.ok && /photo/i.test(r.error)) {
      r = await saveListing({ ...row, status: "draft" }, true);
      draft = true;
    }
    if (!r.ok) return { ok: false, error: r.error };
    return draft
      ? { ok: true, summary: `Saved "${a.title}" as a draft. Add a photo and tap Post to put it live`, result: { table: "listings", id, draft: true }, link: `/market/${id}/edit` }
      : { ok: true, summary: `Posted "${a.title}" on the marketplace`, result: { table: "listings", id }, link: `/market/${id}` };
  },
  undo: async (r) => {
    if (r.draft) return deleteRow("listings", r.id);
    const x = await setListingStatus(String(r.id), "withdrawn");
    return x.ok ? { ok: true } : { ok: false, error: x.error };
  },
});
