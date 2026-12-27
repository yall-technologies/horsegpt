"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DISCIPLINES, isState, parseDollars, parseHands, splitList } from "@/lib/community";
import {
  createFundraiser, createListing, deleteFundraiser, deleteListing, enquire, getFundraiser, myId, myPages, ownPhoto,
  setDonationSession, startDonation, updateFundraiser, updateListing, type Done, type ListingInput,
} from "@/lib/data/community-board";
import { giftCheckoutParams } from "@features/plans-billing";
import { createGiftCheckout, giftPaymentsReady, openSellerCheckout, saleTakesCards } from "@features/plans-billing/server";

// Every write from the community screens. Form actions return a plain-words result the form shows (and reads out).
export type FormResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? s : null);
const ymd = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
const today = () => new Date().toISOString().slice(0, 10);
const orNull = (s: string) => s || null;
const refresh = () => revalidatePath("/community", "layout");
const bad = (message: string): FormResult => ({ ok: false, message });
const said = (d: Done<unknown>, ok: string): FormResult => (d.ok ? { ok: true, message: ok } : { ok: false, message: d.error });

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
async function photoFrom(f: FormData) {
  const p = str(f, "photo_path", 300);
  const me = await myId();
  return p && me && ownPhoto(p, me) ? p : null;
}

// ---------------------------------------------------------------------------
// Fundraisers
function fundraiserFields(f: FormData) {
  const title = str(f, "title", 120);
  const story = str(f, "story", 4000);
  const goal = parseDollars(str(f, "goal", 20));
  const endsIn = str(f, "ends_on", 10);
  const ends_on = endsIn ? ymd(endsIn) : null;
  const thank_you = orNull(str(f, "thank_you", 1000));
  if (title.length < 3) return { error: "Give it a title (3 letters or more)." };
  if (!story) return { error: "Tell members what the money is for." };
  if (!goal || goal < 100) return { error: "Set a goal in dollars, for example 2500." };
  if (endsIn && !ends_on) return { error: "Pick an end date, or leave it empty." };
  if (ends_on && ends_on < today()) return { error: "The end date is in the past." };
  return { title, story, goal_cents: goal, ends_on, thank_you };
}

export async function createFundraiserAction(_: FormResult, f: FormData): Promise<FormResult> {
  const page = uuid(str(f, "page"));
  const pages = await myPages();
  if (!page || !pages.rows.some((p) => p.id === page)) return bad("Pick the farm, rescue or club page this is for.");
  const v = fundraiserFields(f);
  if ("error" in v) return bad(v.error as string);
  const saved = await createFundraiser(page, { ...v, photo_path: await photoFrom(f) });
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/fundraisers/${saved.id}?saved=1`);
}

export async function updateFundraiserAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const v = fundraiserFields(f);
  if ("error" in v) return bad(v.error as string);
  const photo = await photoFrom(f);
  const saved = await updateFundraiser(id, { ...v, ...(photo ? { photo_path: photo } : {}) });
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/fundraisers/${id}?saved=1`);
}

export async function fundraiserStatusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const op = str(f, "op", 10);
  if (!id) return bad("Reload the page and try again.");
  if (op === "delete") {
    const d = await deleteFundraiser(id);
    if (!d.ok) return bad(d.error);
    refresh();
    redirect("/community/fundraisers?deleted=1");
  }
  const close = op === "close";
  const d = await updateFundraiser(id, { status: close ? "closed" : "open", closed_at: close ? new Date().toISOString() : null });
  refresh();
  return said(d, close ? "Closed. No new gifts can come in. The page stays up with the thank-you." : "Open again for gifts.");
}

const NO_CARD_GIFTS = "Card gifts are paused for this fundraiser. Nothing was charged.";
const NO_CHECKOUT = "Checkout didn't open. Nothing was charged. Try again in a minute.";
export async function donateAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!giftPaymentsReady()) return bad("Payments aren't switched on yet. Nothing was charged.");
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const pick = str(f, "amount", 12);
  const cents = parseDollars(pick === "other" ? str(f, "other", 12) : pick);
  if (!cents || cents < 100 || cents > 1_000_000) return bad("Pick an amount between $1 and $10,000.");
  const fr = (await getFundraiser(id)).rows[0];
  if (!fr) return bad("This fundraiser isn't here any more.");
  if (!(await saleTakesCards("gift", id))) return bad(NO_CARD_GIFTS);
  const gift = await startDonation(id, cents, str(f, "show_name") === "yes", orNull(str(f, "message", 300)));
  if (!gift.ok) return bad(gift.error);
  const base = await origin();
  const page = (giftId: string) => ({
    amountCents: cents, name: `Gift to ${fr.title}`,
    successUrl: `${base}/community/fundraisers/${id}/thanks?gift=${giftId}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}/community/fundraisers/${id}?canceled=1`,
    metadata: { donation_id: giftId, fundraiser_id: id },
  });
  // While seller sign-up is on, the gift goes to the page owner's own Stripe account. Off, it goes on below as always.
  const toSeller = await openSellerCheckout({ kind: "gift", sale: gift.id, buyer: (await myId()) ?? "", page: (giftId) => giftCheckoutParams(page(giftId)) });
  if (toSeller && "problem" in toSeller) return bad(toSeller.problem === "no_cards" ? NO_CARD_GIFTS : NO_CHECKOUT);
  if (toSeller) redirect(toSeller.url);
  const session = await createGiftCheckout(page(gift.id));
  if (!session?.url) return bad(NO_CHECKOUT);
  const set = await setDonationSession(gift.id, session.id);
  if (!set.ok) return bad(set.error);
  redirect(session.url);
}

// ---------------------------------------------------------------------------
// Rescue, adoption and rehoming
async function listingFields(f: FormData): Promise<ListingInput | { error: string }> {
  const kind = str(f, "kind", 10) === "adoption" ? "adoption" : "rehoming";
  const page = uuid(str(f, "page"));
  const horse_name = str(f, "horse_name", 80);
  const story = str(f, "story", 3000);
  const state = str(f, "state", 2);
  const ageIn = str(f, "age", 3);
  const age = ageIn ? Number(ageIn) : null;
  const hIn = str(f, "height", 8);
  const height = hIn ? parseHands(hIn) : null;
  const sex = ["mare", "gelding", "stallion"].includes(str(f, "sex", 10)) ? str(f, "sex", 10) : "unknown";
  if (kind === "adoption" && !page) return { error: "Adoption listings come from a rescue page. Pick yours, or list it as a private rehoming." };
  if (page && !(await myPages()).rows.some((p) => p.id === page)) return { error: "You can only list for pages you run." };
  if (!horse_name) return { error: "What's the horse's name?" };
  if (!story) return { error: "Tell people about the horse: temperament, health, what home suits them." };
  if (state && !isState(state)) return { error: "Pick a state from the list." };
  if (ageIn && (!Number.isInteger(age) || (age as number) < 0 || (age as number) > 45)) return { error: "Age is in years, 0 to 45." };
  if (hIn && height == null) return { error: "Height is in hands, like 15.2." };
  return {
    kind, profile_id: kind === "adoption" ? page : null, horse_name, breed: orNull(str(f, "breed", 60)), sex, age_years: age,
    height_hh: height, color: orNull(str(f, "color", 40)), city: orNull(str(f, "city", 80)), state: orNull(state),
    fee_text: orNull(str(f, "fee_text", 80)), suited_for: orNull(str(f, "suited_for", 200)), story, photo_path: await photoFrom(f),
  };
}

export async function createListingAction(_: FormResult, f: FormData): Promise<FormResult> {
  const v = await listingFields(f);
  if ("error" in v) return bad(v.error);
  const saved = await createListing(v);
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/rescue/${saved.id}?saved=1`);
}

export async function updateListingAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const v = await listingFields(f);
  if ("error" in v) return bad(v.error);
  const { photo_path, ...rest } = v;
  const saved = await updateListing(id, { ...rest, ...(photo_path ? { photo_path } : {}) });
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/rescue/${id}?saved=1`);
}

export async function listingStatusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const op = str(f, "op", 10);
  if (!id) return bad("Reload the page and try again.");
  if (op === "delete") {
    const d = await deleteListing(id);
    if (!d.ok) return bad(d.error);
    refresh();
    redirect("/community/rescue?show=mine&deleted=1");
  }
  const status = op === "adopted" ? "adopted" : op === "pending" ? "pending" : "available";
  const d = await updateListing(id, { status, adopted_at: status === "adopted" ? new Date().toISOString() : null });
  refresh();
  return said(d, status === "adopted" ? "Marked adopted. Congratulations to the new home!" : status === "pending" ? "Marked adoption pending." : "Marked available again.");
}

export async function enquireAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const message = str(f, "message", 1500);
  if (!id) return bad("Reload the page and try again.");
  if (!message) return bad("Write a short message: your experience and the home you can give.");
  const d = await enquire(id, message);
  refresh();
  return said(d, "Sent. They can see your message and can message you back.");
}
