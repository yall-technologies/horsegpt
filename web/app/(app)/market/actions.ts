"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { answer, answerRoute, noAiNow } from "@core/ai";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { getMe } from "@core/supabase/server";
import { liveText } from "@core/policy/live";
import { findPlace } from "@/lib/weather";
import {
  addAlert, addReview, contactSeller, getMyListing, removeAlert, replyToReview, saveListing, setLeadStatus, setListingStatus, setSaved,
  startFeature, type Photo,
} from "@/lib/data/market";
import {
  AD_SYSTEM, adPrompt, alertFilters, checkAd, cleanAd, describeFilters, draftAd, isInquiryKind, isKind, isLeadStatus, isUuid, LISTING_STATUSES,
  parseFilters, PHOTO_MAX, priceToCents, readDetails, sectionOf, type AdErrors, type AdFacts, type AdInput, type ListingStatus,
} from "@/lib/market/core";

export type Done = { ok: boolean; message: string } | null;

// ---------- Save (heart) ----------

export async function toggleSaveAction(listingId: string, on: boolean): Promise<{ ok: boolean; saved: boolean; error?: string }> {
  if (!isUuid(listingId)) return { ok: false, saved: !on, error: "That ad wasn't found." };
  const r = await setSaved(listingId, on);
  if (!r.ok) return { ok: false, saved: !on, error: r.error };
  revalidatePath("/market/saved");
  return { ok: true, saved: on };
}

// ---------- Saved searches ----------

export async function saveSearchAction(_: Done, form: FormData): Promise<Done> {
  const f = parseFilters(Object.fromEntries(new URLSearchParams(String(form.get("query") ?? "")).entries()));
  const at = f.near ? await findPlace(f.near).catch(() => null) : null;
  const point = at && { lat: at.lat, lng: at.lon };
  const r = await addAlert(describeFilters(f), alertFilters(f, point));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/saved");
  return { ok: true, message: f.near && !at ? "Saved. We couldn't find that place, so this search isn't limited by distance." : "Saved. New ads that match show up under Saved, with a count of new matches." };
}

export async function removeAlertAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (isUuid(id)) await removeAlert(id);
  revalidatePath("/market/saved");
}

// ---------- Contact the seller ----------

export type ContactDone = { ok: true; message: string; threadId: string | null } | { ok: false; message: string } | null;
export async function contactAction(_: ContactDone, form: FormData): Promise<ContactDone> {
  const listing = String(form.get("listing") ?? "");
  const kind = String(form.get("kind") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(listing) || !isInquiryKind(kind)) return { ok: false, message: "That ad wasn't found. Go back and try again." };
  if (!body) return { ok: false, message: "Write a short message to the seller." };
  if (body.length > 2000) return { ok: false, message: "Messages can be up to 2,000 characters." };
  let offer: number | null = null;
  if (kind === "offer") {
    offer = priceToCents(String(form.get("offer") ?? ""));
    if (!offer) return { ok: false, message: "Type your offer in dollars, like 15000." };
  }
  const r = await contactSeller(listing, kind, body, offer);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/mine");
  const what = kind === "trial" ? "Trial ride request sent." : kind === "offer" ? "Offer sent." : kind === "visit" ? "Visit request sent." : "Question sent.";
  return { ok: true, message: `${what} The seller gets it in Messages.`, threadId: r.data.threadId };
}

// ---------- Seller: ads and leads ----------


export async function leadStatusAction(_: Done, form: FormData): Promise<Done> {
  const id = String(form.get("lead") ?? "");
  const status = String(form.get("status") ?? "");
  if (!isUuid(id) || !isLeadStatus(status)) return { ok: false, message: "Pick a status." };
  const r = await setLeadStatus(id, status);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/mine");
  return { ok: true, message: "Saved." };
}

export async function featureAction(_: Done, form: FormData): Promise<Done> {
  const id = String(form.get("id") ?? "");
  const days = Number(form.get("days"));
  if (!isUuid(id) || (days !== 7 && days !== 30)) return { ok: false, message: "Pick 7 or 30 days." };
  const r = await startFeature(id, days);
  if (!r.ok) return { ok: false, message: r.error };
  if (r.data.free) { revalidatePath("/market/mine"); revalidatePath("/market"); return { ok: true, message: "Featured for free. Your ad now shows first in browse." }; }
  if (r.data.url) redirect(r.data.url);
  return { ok: false, message: "Your featured-ad order is saved, but the payment page isn't switched on yet. Nothing was charged. Try again later." };
}

// ---------- Reviews ----------

export async function reviewAction(_: Done, form: FormData): Promise<Done> {
  const seller = String(form.get("seller") ?? "");
  const listing = String(form.get("listing") ?? "");
  const rating = Number(form.get("rating"));
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(seller) || !isUuid(listing)) return { ok: false, message: "Pick which ad you dealt with them about." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, message: "Pick 1 to 5 stars." };
  if (body.length > 1000) return { ok: false, message: "Reviews can be up to 1,000 characters." };
  const r = await addReview(seller, listing, rating, body);
  if (!r.ok) return { ok: false, message: r.error.startsWith("You can review") ? "You can review a seller after a deal with them is finished." : r.error };
  revalidatePath(`/market/sellers/${seller}`);
  const from = String(form.get("from") ?? "");
  redirect(`/market/sellers/${seller}?reviewed=1${isUuid(from) ? `&l=${from}` : ""}`);
}

export async function replyAction(_: Done, form: FormData): Promise<Done> {
  const id = String(form.get("id") ?? "");
  const reply = String(form.get("reply") ?? "").trim();
  if (!isUuid(id) || !reply) return { ok: false, message: "Write a short reply." };
  if (reply.length > 1000) return { ok: false, message: "Replies can be up to 1,000 characters." };
  const r = await replyToReview(id, reply);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/sellers");
  return { ok: true, message: "Reply posted." };
}

// ---------- Write my ad ----------

export async function writeAdAction(facts: AdFacts): Promise<{ ok: boolean; text: string; note: string }> {
  if (!isKind(facts.kind)) return { ok: false, text: "", note: "Pick what you're listing first." };
  if (!facts.title?.trim()) return { ok: false, text: "", note: "Type a title first, like the horse's name." };
  const f: AdFacts = { ...facts, title: facts.title.slice(0, 120), notes: facts.notes?.slice(0, 1500) };
  const me = await getMe();
  if (!me) return { ok: false, text: "", note: "Sign in again to write an ad." };
  // Admin's own instructions for the writer, with the built-in ones when there are none.
  const system = (await liveText("market_ad_prompt").catch(() => "")) || AD_SYSTEM;
  const ask = { system, messages: [{ role: "user" as const, content: `Write the ad from these facts.\n${adPrompt(f)}` }] };
  const route = await answerRoute(ask);
  const stop = await aiReaderStop("ads", route);
  if (stop) return { ok: true, text: draftAd(f), note: `${stop} Here's a plain first draft from your facts. Read it and add what makes this one special.` };
  try {
    const r = await Promise.race([
      answer({ ...ask, job: "ads", route, tools: {}, usage: { userId: me.userId } }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 25_000)),
    ]);
    const text = cleanAd(r.text ?? "");
    if (text.length >= 40 && aboutThis(text, f)) return { ok: true, text, note: "Written by HorseGPT from your facts. Read it and change anything that isn't right." };
  } catch (e) {
    if (noAiNow(e)) await giveBack(me.userId, "reader");
    // fall through to the plain draft
  }
  return { ok: true, text: draftAd(f), note: "A plain first draft from your facts. Read it and add what makes this one special." };
}

// The model must write about this ad: its title, sire or dam has to appear. Otherwise use the plain draft.
function aboutThis(text: string, f: AdFacts) {
  const t = text.toLowerCase();
  const name = (f.title.toLowerCase().split(/[,(]/)[0] ?? "").trim();
  return [name, f.sire, f.dam].some((w) => w && w.trim().length >= 3 && t.includes(w.toLowerCase().trim()));
}
