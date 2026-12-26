"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { answer } from "@core/ai";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { getMe } from "@core/supabase/server";
import { liveText } from "@core/policy/live";
import { holdAdPhotos, placePoint, readAdPhotos } from "@features/marketplace/server";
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
  const { point, problem } = await placePoint(f.near);
  const r = await addAlert(describeFilters(f), alertFilters(f, point));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/saved");
  return { ok: true, message: problem ? "Saved. We couldn't find that place, so this search isn't limited by distance." : "Saved. New ads that match show up under Saved, with a count of new matches." };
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

export async function listingStatusAction(_: Done, form: FormData): Promise<Done> {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as ListingStatus;
  if (!isUuid(id) || !LISTING_STATUSES.includes(status)) return { ok: false, message: "That change wasn't understood." };
  if (status === "active") await readAdPhotos(id, ((await getMyListing(id)).listing?.photos ?? []).map((p) => p.path));
  const r = await setListingStatus(id, status);
  if (!r.ok && r.held) await holdAdPhotos(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/mine");
  revalidatePath(`/market/${id}`);
  const words: Record<string, string> = { active: "The ad is live.", pending: "Marked sale pending.", sold: "Marked sold. Congratulations.", withdrawn: "The ad is taken down. You can put it back live any time." };
  return { ok: true, message: words[status] ?? "Updated." };
}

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
  const stop = await aiReaderStop();
  if (stop) return { ok: true, text: draftAd(f), note: `${stop} Here's a plain first draft from your facts. Read it and add what makes this one special.` };
  // Admin's own instructions for the writer, with the built-in ones when there are none.
  const system = (await liveText("market_ad_prompt").catch(() => "")) || AD_SYSTEM;
  try {
    const r = await Promise.race([
      answer({ system, messages: [{ role: "user", content: `Write the ad from these facts.\n${adPrompt(f)}` }], tools: {}, usage: { userId: me.userId } }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 25_000)),
    ]);
    const text = cleanAd(r.text ?? "");
    if (text.length >= 40 && aboutThis(text, f)) return { ok: true, text, note: "Written by HorseGPT from your facts. Read it and change anything that isn't right." };
  } catch {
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

// ---------- Post or edit an ad ----------

export type AdState = { errors?: AdErrors; message?: string } | null;

export async function saveAdAction(_: AdState, form: FormData): Promise<AdState> {
  const me = await getMe();
  if (!me) return { message: "Sign in again to post an ad." };
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const kind = s("kind");
  if (!isKind(kind)) return { message: "Pick what you're listing." };
  const existing = s("id");
  const isNew = !isUuid(existing);
  // New ads get their id in the browser first, so photos can go straight to storage under it.
  const id = isNew ? (isUuid(s("new_id")) ? s("new_id") : randomUUID()) : existing;
  const publish = s("intent") !== "draft";

  let kept: Photo[] = [];
  if (!isNew) {
    const cur = await getMyListing(id);
    if (!cur.listing) return { message: "That ad wasn't found, or it isn't yours." };
    const keep = new Set(form.getAll("keep_photo").map(String));
    kept = cur.listing.photos.filter((p) => keep.has(p.path)).map(({ path, alt }) => ({ path, alt }));
  }
  // Photos were sent from the browser straight to the member's own folder for this ad.
  const prefix = `${me.userId}/${id}/`;
  const added: Photo[] = form.getAll("photo_path").map(String).filter((p) => p.startsWith(prefix) && p.length < 200 && !p.includes(".."))
    .map((path) => ({ path, alt: null }));
  if (kept.length + added.length > PHOTO_MAX) return { errors: { photos: `Up to ${PHOTO_MAX} photos per ad.` } };

  const input: AdInput = {
    kind, title: s("title"), description: s("description"), price: s("price"), price_mode: s("price_mode"), breed: s("breed"), sex: s("sex"),
    color: s("color"), foal_year: s("foal_year"), height: s("height"), disciplines: form.getAll("disciplines").map(String).slice(0, 8), sire: s("sire"),
    dam: s("dam"), city: s("city"), state: s("state").toUpperCase(), video_url: s("video_url"), photoCount: kept.length + added.length,
  };
  const errors = checkAd(input, publish);
  // The database needs a photo for equipment and stock too; say so before anything is sent to it.
  const details = readDetails(kind, s);
  if (publish && !input.photoCount && !["tack", "property", "feed"].includes(sectionOf(kind, details.category))) errors.photos ??= "Add at least one photo before you publish. Ads with photos get far more questions.";
  if (Object.keys(errors).length) return { errors, message: "A few things need fixing before the ad can be saved." };

  const photos: Photo[] = [...kept, ...added];
  const animal = s("animal_id");
  const profile = s("profile_id");
  const horse = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"].includes(kind);
  if (publish) await readAdPhotos(id, photos.map((p) => p.path));
  const ad: Parameters<typeof saveListing>[0] = {
    id, kind, status: publish ? "active" : "draft", title: input.title.slice(0, 120), description: input.description || null,
    price_cents: input.price_mode === "call" || input.price_mode === "free" ? null : priceToCents(input.price), price_mode: input.price_mode,
    animal_id: horse && isUuid(animal) ? animal : null, registry_horse_id: horse ? s("registry_horse_id").slice(0, 40) || null : null,
    profile_id: isUuid(profile) ? profile : null,
    breed: horse ? input.breed || null : null, sex: horse ? input.sex || null : null, color: horse ? input.color || null : null,
    foal_year: horse && input.foal_year ? Number(input.foal_year) : null, height_hands: horse && input.height ? Number(input.height) : null,
    disciplines: horse ? input.disciplines : [], sire: horse ? input.sire || null : null, dam: horse ? input.dam || null : null,
    city: input.city.slice(0, 60) || null, state: input.state || null, details, photos, video_url: input.video_url || null,
    share_records: horse && form.get("share_records") === "yes",
  };
  const r = await saveListing(ad, isNew);
  if (!r.ok && r.held) {
    // Nothing typed is lost: the ad is kept as a draft while staff look at the photos.
    const kept = await saveListing({ ...ad, status: "draft" }, isNew);
    if (kept.ok && await holdAdPhotos(id)) redirect("/market/mine?saved=photos");
  }
  if (!r.ok) return { message: r.error };
  revalidatePath("/market");
  revalidatePath("/market/mine");
  redirect(publish ? `/market/${id}?posted=1` : "/market/mine?saved=draft");
}
