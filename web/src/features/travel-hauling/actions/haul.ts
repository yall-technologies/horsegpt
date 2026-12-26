"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { callName, listHorses } from "@/lib/data/care";
import { isYmd, longDate, todayIn } from "@/lib/care-dates";
import { createHaulPost, getHaulPost } from "@/lib/data/travel";
import { isState, stateName } from "@/lib/travel/states";
import { HAUL_MAX, REVIEW_MAX, STARS_MAX } from "../components/haul-limits";
import { answerHaul, editHaulPost, putHaulOnTrip, quoteHaul, sendHaulRequest, type AskHorse } from "../data/haul-requests";
import { saveHaulReview } from "../data/reviews";
import { centsIn, numberIn, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { PRICE_KINDS, TRAILER_TYPES, isKey } from "../domain/words";

const no = (message: string): FormResult => ({ ok: false, message });
function refresh() {
  revalidatePath("/travel/haul");
  revalidatePath("/travel/haul/requests");
}

// The one set of checks for posting and editing a post.
async function readPost(f: FormData) {
  const kind = text(f, "kind");
  const fromState = text(f, "fromState");
  const toState = text(f, "toState");
  const leaveOn = text(f, "date");
  const spaces = numberIn(f, "spaces", 1, HAUL_MAX.horses);
  const price = centsIn(f, "price");
  const priceKind = text(f, "priceKind");
  const trailer = text(f, "trailer");
  if (kind !== "have_room" && kind !== "need_ride") return "Pick 'I have room' or 'I need a ride'.";
  if (!isState(fromState)) return "Pick the state you're leaving from.";
  if (!isState(toState)) return "Pick the state you're going to.";
  if (!isYmd(leaveOn)) return "Pick the day you leave.";
  if (leaveOn < todayIn(await getTz())) return "That day has passed. Pick today or a day coming up.";
  if (spaces === "bad") return `Spaces is a number from 1 to ${HAUL_MAX.horses}.`;
  if (price === "bad") return "Type the price in dollars, for example 250.";
  return {
    post: { kind: kind as "have_room" | "need_ride", fromCity: textOrNull(f, "fromCity", HAUL_MAX.town), fromState, toCity: textOrNull(f, "toCity", HAUL_MAX.town), toState, leaveOn, spaces, notes: textOrNull(f, "notes", HAUL_MAX.notes) },
    extras: { price_cents: price, price_kind: isKey(PRICE_KINDS, priceKind) ? priceKind : null, trailer_type: isKey(TRAILER_TYPES, trailer) ? trailer : null },
  };
}

export async function postHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const read = await readPost(f);
  if (typeof read === "string") return no(read);
  const { post, extras } = read;
  const r = await createHaulPost(post);
  if (!r.ok) return no(r.error);
  const extra = Object.values(extras).some((v) => v !== null) ? await editHaulPost(r.id, extras) : null;
  refresh();
  const said = `Posted: ${post.kind === "have_room" ? "room" : "a ride needed"} from ${stateName(post.fromState)} to ${stateName(post.toState)}, ${longDate(post.leaveOn)}. Other members can see it now.`;
  return { ok: true, id: r.id, message: extra && !extra.ok ? `${said} The price and trailer didn't save. Add them with Edit post.` : said };
}

export async function editHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "post");
  const read = await readPost(f);
  if (typeof read === "string") return no(read);
  if (!id) return no("That post isn't there any more.");
  const p = read.post;
  const r = await editHaulPost(id, { kind: p.kind, from_city: p.fromCity, from_state: p.fromState, to_city: p.toCity, to_state: p.toState, leave_on: p.leaveOn, spaces: p.spaces, notes: p.notes, ...read.extras });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, id, message: "Your post is updated." };
}

export async function reopenHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const post = await getHaulPost(text(f, "post"));
  if (!post?.mine) return no("That post isn't there any more.");
  if (post.leaveOn < todayIn(await getTz())) return no("That day has passed. Change the date with Edit post first.");
  const r = await editHaulPost(post.id, { status: "open" });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your post is open again." };
}

async function askedHorses(f: FormData): Promise<AskHorse[] | string> {
  const picked = f.getAll("horse").map(String);
  const mine = picked.length ? (await listHorses()).rows : [];
  const notes = (suffix: string) => ({ feed: textOrNull(f, `feed_${suffix}`, HAUL_MAX.horseNote), care: textOrNull(f, `care_${suffix}`, HAUL_MAX.horseNote) });
  const out: AskHorse[] = [];
  for (const id of picked) {
    const horse = mine.find((h) => h.id === id);
    if (!horse) return "One of those horses isn't on your list any more.";
    out.push({ animal_id: id, name: callName(horse), ...notes(id) });
  }
  const other = text(f, "other", HAUL_MAX.horseName);
  if (other) out.push({ animal_id: null, name: other, ...notes("other") });
  return out.length ? out : "Pick a horse, or type its name.";
}

export async function sendRequestAction(_: FormResult, f: FormData): Promise<FormResult> {
  const post = await getHaulPost(text(f, "post"));
  if (!post || post.status !== "open") return no("That post is closed or gone.");
  const offer = post.kind === "need_ride";
  const price = offer ? centsIn(f, "price") : null;
  const count = offer ? numberIn(f, "count", 1, HAUL_MAX.horses) : null;
  if (price === "bad" || (offer && price === null)) return no("Put in your price. Use 0 if you'd do it for free.");
  if (count === "bad") return no(`Horses is a number from 1 to ${HAUL_MAX.horses}.`);
  const horses = offer ? [] : await askedHorses(f);
  if (typeof horses === "string") return no(horses);
  const r = await sendHaulRequest(post.id, {
    horses, count, quoteCents: price, message: textOrNull(f, "message", HAUL_MAX.message),
    pickup: textOrNull(f, "pickup", HAUL_MAX.place), dropoff: textOrNull(f, "dropoff", HAUL_MAX.place),
  });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, id: r.id, message: offer ? `Your offer went to ${post.authorName}.` : `Your request went to ${post.authorName}.` };
}

export async function quoteHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const price = centsIn(f, "price");
  if (!id) return no("That isn't there any more.");
  if (price === "bad" || price === null) return no("Put in your price. Use 0 if you'd do it for free.");
  const r = await quoteHaul(id, price, textOrNull(f, "note", HAUL_MAX.quoteNote));
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your price is sent." };
}

const ANSWERED = { accept: "You agreed to the haul.", decline: "Done. They've been told.", cancel: "The haul is called off.", done: "You marked it done." } as const;

export async function answerHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const what = text(f, "what");
  if (!id || !isKey(ANSWERED, what)) return no("That isn't there any more.");
  const r = await answerHaul(id, what);
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: ANSWERED[what] };
}

export async function haulToTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const trip = uuidOrNull(f, "trip");
  if (!id || !trip) return no("Pick a trip.");
  const r = await putHaulOnTrip(id, trip);
  if (!r.ok) return no(r.error);
  refresh();
  revalidatePath(`/travel/trips/${trip}`);
  return { ok: true, message: "It's on your trip. They can follow along." };
}

export async function haulReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const stars = numberIn(f, "stars", 1, STARS_MAX);
  if (!id) return no("That isn't there any more.");
  if (stars === null || stars === "bad") return no("Pick how many stars.");
  const r = await saveHaulReview(id, stars, textOrNull(f, "body", REVIEW_MAX));
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your review is posted." };
}
