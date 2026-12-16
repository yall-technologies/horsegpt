"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DISCIPLINES, isState, parseDollars, parseHands, splitList } from "@/lib/community";
import {
  amIMinor, applyToJob, createFundraiser, createJob, createListing, deleteCard, deleteFundraiser, deleteJob, deleteListing,
  enquire, getFundraiser, myCards, myId, myPages, ownPhoto, saveCard, saveFanScore, saveFantasy, setDonationSession, setJobSaved,
  startDonation, updateFundraiser, updateJob, updateListing, wave, type Done, type JobInput, type ListingInput, type MeetKind,
} from "@/lib/data/community-board";
import { parseScore } from "@/lib/fan-judging";
import { checkPicks } from "@/lib/fantasy";
import { createCheckout, stripeReady } from "@/lib/stripe";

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

export async function donateAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!stripeReady()) return bad("Payments aren't switched on yet. Nothing was charged.");
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const pick = str(f, "amount", 12);
  const cents = parseDollars(pick === "other" ? str(f, "other", 12) : pick);
  if (!cents || cents < 100 || cents > 1_000_000) return bad("Pick an amount between $1 and $10,000.");
  const fr = (await getFundraiser(id)).rows[0];
  if (!fr) return bad("This fundraiser isn't here any more.");
  const gift = await startDonation(id, cents, str(f, "show_name") === "yes", orNull(str(f, "message", 300)));
  if (!gift.ok) return bad(gift.error);
  const base = await origin();
  const session = await createCheckout({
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
// Jobs
async function jobFields(f: FormData): Promise<JobInput | { error: string }> {
  const kind = str(f, "kind", 20) === "working_student" ? "working_student" : "job";
  const role = str(f, "role", 120);
  const state = str(f, "state", 2);
  const startIn = str(f, "start_on", 10);
  const page = uuid(str(f, "page"));
  if (role.length < 2) return { error: "Say what the job is, for example “Barn manager”." };
  if (state && !isState(state)) return { error: "Pick a state from the list." };
  if (startIn && !ymd(startIn)) return { error: "Pick a start date, or leave it empty." };
  if (page && !(await myPages()).rows.some((p) => p.id === page)) return { error: "You can only post for pages you run." };
  return {
    kind, role, discipline: orNull(str(f, "discipline", 60)), city: orNull(str(f, "city", 80)), state: orNull(state),
    pay_text: orNull(str(f, "pay_text", 120)), housing: str(f, "housing") === "yes", start_on: startIn ? ymd(startIn) : null,
    details: orNull(str(f, "details", 3000)), profile_id: page,
  };
}

export async function createJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const v = await jobFields(f);
  if ("error" in v) return bad(v.error);
  const saved = await createJob(v);
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/jobs/${saved.id}?saved=1`);
}

export async function updateJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  if (!id) return bad("Reload the page and try again.");
  const v = await jobFields(f);
  if ("error" in v) return bad(v.error);
  const saved = await updateJob(id, v);
  if (!saved.ok) return bad(saved.error);
  refresh();
  redirect(`/community/jobs/${id}?saved=1`);
}

export async function jobStatusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const op = str(f, "op", 10);
  if (!id) return bad("Reload the page and try again.");
  if (op === "delete") {
    const d = await deleteJob(id);
    if (!d.ok) return bad(d.error);
    refresh();
    redirect("/community/jobs?tab=mine&deleted=1");
  }
  const filled = op === "filled";
  const d = await updateJob(id, { status: filled ? "filled" : "open", filled_at: filled ? new Date().toISOString() : null });
  refresh();
  return said(d, filled ? "Marked filled. It's off the board now." : "Open again. It's back on the board.");
}

export async function saveJobAction(id: string, on: boolean): Promise<Done> {
  if (!uuid(id)) return { ok: false, error: "Reload the page and try again." };
  const d = await setJobSaved(id, on);
  if (d.ok) refresh();
  return d;
}

export async function applyAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const note = str(f, "note", 1500);
  if (!id) return bad("Reload the page and try again.");
  if (!note) return bad("Say a little about yourself: experience, when you can start, how to reach you on HorseGPT.");
  const d = await applyToJob(id, note);
  refresh();
  return said(d, "Sent. The poster can see your note and can message you back.");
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

// ---------------------------------------------------------------------------
// Meet horse people
export async function saveCardAction(_: FormResult, f: FormData): Promise<FormResult> {
  const kind: MeetKind = str(f, "kind", 10) === "dating" ? "dating" : "buddy";
  const state = str(f, "state", 2);
  if (state && !isState(state)) return bad("Pick a state from the list.");
  const picked = f.getAll("disciplines").map(String).filter((d) => (DISCIPLINES as readonly string[]).includes(d));
  const disciplines = [...new Set([...picked, ...splitList(str(f, "other_disciplines", 200))])].slice(0, 6);
  const looking_for = f.getAll("looking_for").map(String).filter((v) => ["riding_buddy", "hauling_partner", "barn_friend"].includes(v));
  if (kind === "buddy" && looking_for.length === 0) return bad("Pick at least one thing you're looking for.");
  const adultTick = str(f, "adult") === "yes";
  if (kind === "dating") {
    const minor = await amIMinor();
    if (minor === true) return bad("Dating is for members 18 and older.");
    if (minor === null) return bad("We couldn't check your account. Try again in a minute.");
    const had = (await myCards()).rows.find((c) => c.kind === "dating")?.adult_confirmed_at;
    if (!had && !adultTick) return bad("Tick the box to confirm you are 18 or older.");
  }
  const d = await saveCard({
    kind, headline: orNull(str(f, "headline", 160)), about: orNull(str(f, "about", 600)), disciplines, city: orNull(str(f, "city", 80)),
    state: orNull(state), looking_for: kind === "buddy" ? looking_for : [], visible: str(f, "visible") !== "no", adult_confirmed: adultTick,
  });
  if (!d.ok) return bad(d.error);
  refresh();
  redirect(`/community/meet?mode=${kind}&saved=1`);
}

export async function deleteCardAction(_: FormResult, f: FormData): Promise<FormResult> {
  const kind: MeetKind = str(f, "kind", 10) === "dating" ? "dating" : "buddy";
  const d = await deleteCard(kind);
  if (!d.ok) return bad(d.error);
  refresh();
  redirect(`/community/meet?mode=${kind}&removed=1`);
}

export async function waveAction(to: string, kind: MeetKind, on: boolean): Promise<Done<boolean>> {
  if (!uuid(to)) return { ok: false, error: "Reload the page and try again." };
  // No page refresh: the button keeps its own state, so a wave back doesn't make the card jump to another tab.
  return wave(to, kind === "dating" ? "dating" : "buddy", on);
}

// ---------------------------------------------------------------------------
// Fan judging and fantasy
export async function scoreAction(classId: string, entryId: string, text: string): Promise<Done<number | null>> {
  if (!uuid(classId) || !uuid(entryId)) return { ok: false, error: "Reload the page and try again." };
  const t = text.trim();
  const score = t ? parseScore(t) : null;
  if (t && score == null) return { ok: false, error: "Type a score like 72.5 (0 to 1000)." };
  const d = await saveFanScore(classId, entryId, score);
  if (!d.ok) return d;
  refresh();
  return { ok: true, id: score };
}

export async function fantasyAction(eventId: string, picks: string[], costs: Record<string, number>): Promise<Done<number>> {
  if (!uuid(eventId) || picks.some((p) => !uuid(p))) return { ok: false, error: "Reload the page and try again." };
  const check = checkPicks(picks, new Map(Object.entries(costs)));
  if (!check.ok) return { ok: false, error: check.error };
  const d = await saveFantasy(eventId, picks);
  if (d.ok) refresh();
  return d;
}
