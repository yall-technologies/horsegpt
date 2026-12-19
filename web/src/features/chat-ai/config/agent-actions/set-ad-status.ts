import "server-only";
import { z } from "zod";
import { setListingStatus, myListings } from "@/lib/data/market";
import { nextStatuses, STATUS_LABEL, type ListingStatus } from "@/lib/market/core";
import { str, isErr, pickByWords } from "./kit";
import { define } from "./types";

export const setAdStatusAction = define({
  key: "set_ad_status", label: "Pause, mark sold or relist an ad", area: "marketplace", risk: "confirm", reach: "public",
  describe: "Change one of the member's own marketplace ads: sold, pending (sale pending), withdrawn (take it down) or active (put it back up). Public, so the member taps Confirm. Name the ad by its title words.",
  input: z.object({ ad: str(200).describe("The ad's title words"), status: z.enum(["active", "pending", "sold", "withdrawn"]) }),
  preview: async (a) => {
    const { rows, state } = await myListings();
    if (state !== "ok") return { error: "Your ads could not be read right now. Try again in a minute." };
    const ad = pickByWords(rows, a.ad, "ads");
    if (isErr(ad)) return ad;
    return `Change your ad "${ad.title}" from ${STATUS_LABEL[ad.status as ListingStatus]} to ${STATUS_LABEL[a.status as ListingStatus]}`;
  },
  run: async (a) => {
    const { rows, state } = await myListings();
    if (state !== "ok") return { ok: false, error: "Your ads could not be read right now. Try again in a minute." };
    const ad = pickByWords(rows, a.ad, "ads");
    if (isErr(ad)) return { ok: false, error: ad.error };
    const from = ad.status as ListingStatus;
    const to = a.status as ListingStatus;
    if (from === to) return { ok: false, error: `"${ad.title}" is already ${STATUS_LABEL[to]}.` };
    if (!nextStatuses(from).includes(to)) return { ok: false, error: `An ad that is ${STATUS_LABEL[from]} can't go straight to ${STATUS_LABEL[to]}. Open it under My ads.` };
    const r = await setListingStatus(ad.id, to);
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Your ad "${ad.title}" is now ${STATUS_LABEL[to]}`, result: { table: "listings", id: ad.id, from }, link: `/market/${ad.id}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string" || typeof r.from !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await setListingStatus(r.id, r.from as ListingStatus);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Change it back under My ads." };
  },
});
