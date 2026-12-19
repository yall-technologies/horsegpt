"use server";
import { socialLimits } from "../config/limits";
import { AGE_MAX_YEARS, CAP_AMOUNT_TEXT, CAP_DIGITS, CAP_ID, CAP_LINE, CAP_LONG, CAP_MESSAGE, CAP_MONEY, CAP_NAME, CAP_NOTE, CAP_REF, CAP_SHORT_CODE, CAP_STORY, CAP_STORY_LONG, CAP_WORD, ISO_DAY, MIN_TITLE } from "../config/caps";
import type { FormResult } from "./form-result";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DISCIPLINES, isState, money, parseDollars, parseHands, splitList } from "../domain/community";
import {
  createFundraiser, createListing, deleteFundraiser, deleteListing, enquire, getFundraiser, myId, myPages, ownPhoto,
  setDonationSession, startDonation, updateFundraiser, updateListing, type Done, type ListingInput,
} from "./community-board";
import { createGiftCheckout, giftPaymentsReady } from "@features/plans-billing/server";

// Every write from the community screens. Form actions return a plain-words result the form shows (and reads out).

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? s : null);
const ymd = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
const today = () => new Date().toISOString().slice(0, ISO_DAY);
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
  const p = str(f, "photo_path", CAP_NOTE);
  const me = await myId();
  return p && me && ownPhoto(p, me) ? p : null;
}

// ---------------------------------------------------------------------------
// Fundraisers
function fundraiserFields(f: FormData) {
  const title = str(f, "title", CAP_NAME);
  const story = str(f, "story", CAP_STORY_LONG);
  const goal = parseDollars(str(f, "goal", CAP_AMOUNT_TEXT));
  const endsIn = str(f, "ends_on", CAP_SHORT_CODE);
  const ends_on = endsIn ? ymd(endsIn) : null;
  const thank_you = orNull(str(f, "thank_you", CAP_LONG));
  if (title.length < MIN_TITLE) return { error: "Give it a title (3 letters or more)." };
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
  const op = str(f, "op", CAP_SHORT_CODE);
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

export async function donateAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!giftPaymentsReady()) return bad("Payments aren't switched on yet. Nothing was charged.");
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const pick = str(f, "amount", CAP_MONEY);
  const cents = parseDollars(pick === "other" ? str(f, "other", CAP_MONEY) : pick);
  const L = await socialLimits();
  const lo = L.social_donation_min_cents, hi = L.social_donation_max_cents;
  if (!cents || cents < lo || cents > hi) return bad(`Pick an amount between ${money(lo)} and ${money(hi)}.`);
  const fr = (await getFundraiser(id)).rows[0];
  if (!fr) return bad("This fundraiser isn't here any more.");
  const gift = await startDonation(id, cents, str(f, "show_name") === "yes", orNull(str(f, "message", CAP_NOTE)));
  if (!gift.ok) return bad(gift.error);
  const base = await origin();
  const session = await createGiftCheckout({
    amountCents: cents, name: `Gift to ${fr.title}`,
    successUrl: `${base}/community/fundraisers/${id}/thanks?gift=${gift.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}/community/fundraisers/${id}?canceled=1`,
    metadata: { donation_id: gift.id, fundraiser_id: id },
  });
  if (!session?.url) return bad("Checkout didn't open. Nothing was charged. Try again in a minute.");
  const set = await setDonationSession(gift.id, session.id);
  if (!set.ok) return bad(set.error);
  redirect(session.url);
}

// ---------------------------------------------------------------------------
// Rescue, adoption and rehoming
async function listingFields(f: FormData): Promise<ListingInput | { error: string }> {
  const kind = str(f, "kind", CAP_SHORT_CODE) === "adoption" ? "adoption" : "rehoming";
  const page = uuid(str(f, "page"));
  const horse_name = str(f, "horse_name", CAP_REF);
  const story = str(f, "story", CAP_STORY);
  const state = str(f, "state", 2);
  const ageIn = str(f, "age", CAP_SHORT_CODE);
  const age = ageIn ? Number(ageIn) : null;
  const hIn = str(f, "height", CAP_DIGITS);
  const height = hIn ? parseHands(hIn) : null;
  const sex = ["mare", "gelding", "stallion"].includes(str(f, "sex", CAP_SHORT_CODE)) ? str(f, "sex", CAP_SHORT_CODE) : "unknown";
  if (kind === "adoption" && !page) return { error: "Adoption listings come from a rescue page. Pick yours, or list it as a private rehoming." };
  if (page && !(await myPages()).rows.some((p) => p.id === page)) return { error: "You can only list for pages you run." };
  if (!horse_name) return { error: "What's the horse's name?" };
  if (!story) return { error: "Tell people about the horse: temperament, health, what home suits them." };
  if (state && !isState(state)) return { error: "Pick a state from the list." };
  if (ageIn && (!Number.isInteger(age) || (age as number) < 0 || (age as number) > AGE_MAX_YEARS)) return { error: "Age is in years, 0 to 45." };
  if (hIn && height == null) return { error: "Height is in hands, like 15.2." };
  return {
    kind, profile_id: kind === "adoption" ? page : null, horse_name, breed: orNull(str(f, "breed", CAP_WORD)), sex, age_years: age,
    height_hh: height, color: orNull(str(f, "color", CAP_ID)), city: orNull(str(f, "city", CAP_REF)), state: orNull(state),
    fee_text: orNull(str(f, "fee_text", CAP_REF)), suited_for: orNull(str(f, "suited_for", CAP_LINE)), story, photo_path: await photoFrom(f),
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
  const op = str(f, "op", CAP_SHORT_CODE);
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
  const message = str(f, "message", CAP_MESSAGE);
  if (!id) return bad("Reload the page and try again.");
  if (!message) return bad("Write a short message: your experience and the home you can give.");
  const d = await enquire(id, message);
  refresh();
  return said(d, "Sent. They can see your message and can message you back.");
}
