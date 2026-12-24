"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isYmd, longDate, todayIn, addDays } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import {
  addStop, addTrailer, closeHaulPost, createHaulPost, createTrip, deleteTrip, getHaulPost, getTrip, listTrailers, messageMember,
  editChecklist, putTripOnCalendar, removeStop, setStopStatus, addStay,
} from "@/lib/data/travel";
import { db } from "@core/data/db";
import { getMe } from "@core/supabase/server";
import { isStopType } from "@/lib/travel/stop-types";
import { isState, stateName } from "@/lib/travel/states";
import { keyOf, standardChecklist, type CheckItem } from "@/lib/travel/trip";
import { getTz } from "@core/config/tz";

// Every write from the travel screens. Each returns plain words the form shows (and reads out).
export type FormResult = { ok: boolean; message: string; id?: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const orNull = (s: string) => (s ? s : null);
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

// ---- trips ----
export async function createTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const tz = await getTz();
  const title = str(f, "title", 120);
  const leaveOn = str(f, "leave", 10);
  const returnOn = str(f, "return", 10);
  const fromState = str(f, "from", 2);
  const toStates = [...new Set(f.getAll("to").map(String).filter(isState))].slice(0, 20);
  if (!title) return { ok: false, message: "Give the trip a name, for example 'Fort Worth futurity'." };
  if (!isYmd(leaveOn)) return { ok: false, message: "Pick the day you leave." };
  if (leaveOn < addDays(todayIn(tz), -365)) return { ok: false, message: "That leave day is more than a year ago. Pick the day you leave." };
  if (returnOn && (!isYmd(returnOn) || returnOn < leaveOn)) return { ok: false, message: "The day you come home has to be on or after the day you leave." };
  if (fromState && !isState(fromState)) return { ok: false, message: "Pick the state you leave from." };
  const animalIds: string[] = [];
  for (const id of f.getAll("horse").map(String)) {
    if (!isId(id)) continue;
    if (!(await getHorse(id))) return { ok: false, message: "One of those horses isn't on your list any more." };
    animalIds.push(id);
  }
  let trailerId = orNull(str(f, "trailer", 40));
  if (trailerId === "new") {
    const name = str(f, "trailerName", 120);
    if (!name) return { ok: false, message: "Type a name for the new trailer, for example '3-horse slant'." };
    const t = await addTrailer(name);
    if (!t.ok) return { ok: false, message: t.error };
    trailerId = t.id;
  } else if (trailerId) {
    const { rows } = await listTrailers();
    if (!rows.some((t) => t.id === trailerId)) return { ok: false, message: "That trailer isn't on your list." };
  }
  const saved = await createTrip({
    title, leaveOn, returnOn: orNull(returnOn), fromState: orNull(fromState), toStates, destination: orNull(str(f, "destination", 200)),
    animalIds, trailerId, checklist: standardChecklist(), notes: orNull(str(f, "notes", 2000)),
  });
  if (!saved.ok) return { ok: false, message: saved.error };
  revalidatePath("/travel");
  redirect(`/travel/trips/${saved.id}?new=1`);
}

async function editList(f: FormData, change: (items: CheckItem[]) => CheckItem[] | string): Promise<FormResult> {
  const id = str(f, "trip", 40);
  const r = await editChecklist(id, change);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/travel/trips/${id}`);
  revalidatePath("/travel");
  return { ok: true, message: "Checklist saved." };
}

export async function toggleItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  const key = str(f, "key", 60);
  const done = str(f, "done", 1) === "1";
  return editList(f, (items) => items.some((i) => i.key === key) ? items.map((i) => (i.key === key ? { ...i, done } : i)) : "That item is gone. Reload the page.");
}

export async function addItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  const label = str(f, "label", 120);
  if (!label) return { ok: false, message: "Type what to add, for example 'Extra hay net'." };
  return editList(f, (items) => {
    if (items.length >= 80) return "The list is full (80 items). Remove one first.";
    let key = keyOf(label);
    while (items.some((i) => i.key === key)) key = `${key}-x`;
    return [...items, { key, label, done: false }];
  });
}

export async function removeItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  const key = str(f, "key", 60);
  return editList(f, (items) => items.filter((i) => i.key !== key));
}

export async function tripCalendarAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = await getTrip(str(f, "trip", 40));
  if (!trip) return { ok: false, message: "That trip isn't on your list any more." };
  const r = await putTripOnCalendar(trip, await getTz());
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/travel/trips/${trip.id}`);
  revalidatePath("/calendar");
  return { ok: true, message: `On your calendar: leave for ${trip.title}, ${longDate(trip.leaveOn)}.` };
}

export async function deleteTripAction(f: FormData): Promise<void> {
  await deleteTrip(str(f, "trip", 40));
  revalidatePath("/travel");
  redirect("/travel");
}

// ---- hauling load board ----
export async function postHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const tz = await getTz();
  const kind = str(f, "kind", 12);
  const fromState = str(f, "fromState", 2);
  const toState = str(f, "toState", 2);
  const leaveOn = str(f, "date", 10);
  const spacesIn = str(f, "spaces", 3);
  const spaces = spacesIn ? Number(spacesIn) : null;
  if (kind !== "have_room" && kind !== "need_ride") return { ok: false, message: "Pick 'I have room' or 'I need a ride'." };
  if (!isState(fromState)) return { ok: false, message: "Pick the state you're leaving from." };
  if (!isState(toState)) return { ok: false, message: "Pick the state you're going to." };
  if (!isYmd(leaveOn)) return { ok: false, message: "Pick the day you leave." };
  if (leaveOn < todayIn(tz)) return { ok: false, message: "That day has passed. Pick today or a day coming up." };
  if (spaces !== null && (!Number.isInteger(spaces) || spaces < 1 || spaces > 30)) return { ok: false, message: "Spaces is a number from 1 to 30." };
  const r = await createHaulPost({
    kind, fromCity: orNull(str(f, "fromCity", 80)), fromState, toCity: orNull(str(f, "toCity", 80)), toState, leaveOn, spaces,
    notes: orNull(str(f, "notes", 1000)),
  });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/travel/haul");
  return { ok: true, id: r.id, message: `Posted: ${kind === "have_room" ? "room" : "a ride needed"} from ${stateName(fromState)} to ${stateName(toState)}, ${longDate(leaveOn)}. Other members can see it now.` };
}

export async function closeHaulAction(f: FormData): Promise<void> {
  await closeHaulPost(str(f, "post", 40));
  revalidatePath("/travel/haul");
}

export async function contactHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const post = await getHaulPost(str(f, "post", 40));
  const body = str(f, "body", 2000);
  if (!post || post.status !== "open") return { ok: false, message: "That post is closed or gone." };
  if (post.mine) return { ok: false, message: "That's your own post." };
  if (!body) return { ok: false, message: "Write a message first." };
  const r = await messageMember(post.authorId, body);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/messages");
  return { ok: true, id: r.id, message: `Sent to ${post.authorName}. Their reply shows in Messages.` };
}

// ---- travel stops ----
const yesNo = (f: FormData, k: string) => (str(f, k, 3) === "yes" ? true : str(f, k, 3) === "no" ? false : null);

export async function addStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = str(f, "name", 120);
  const state = str(f, "state", 2);
  const phone = str(f, "phone", 25);
  const website = str(f, "website", 300);
  const stallsIn = str(f, "stalls", 5);
  const stalls = stallsIn ? Number(stallsIn) : null;
  const lat = str(f, "lat", 20), lng = str(f, "lng", 20);
  if (name.length < 2) return { ok: false, message: "Type the stop's name." };
  if (!isState(state)) return { ok: false, message: "Pick the state it's in." };
  if (phone && !/^[0-9+() .-]{7,25}$/.test(phone)) return { ok: false, message: "Type the phone number with digits only, for example 555-123-4567." };
  if (website && !/^https:\/\/[^ ]{3,300}$/.test(website)) return { ok: false, message: "The website has to start with https://" };
  if (stalls !== null && (!Number.isInteger(stalls) || stalls < 0 || stalls > 2000)) return { ok: false, message: "Stalls is a number from 0 to 2000." };
  const latN = lat ? Number(lat) : null, lngN = lng ? Number(lng) : null;
  const hasPlace = latN !== null && lngN !== null && Number.isFinite(latN) && Number.isFinite(lngN) && Math.abs(latN) <= 90 && Math.abs(lngN) <= 180;
  const typeIn = str(f, "type", 12);
  const mapUrl = str(f, "map", 400);
  if (mapUrl && !/^https:\/\/[^ ]{3,390}$/.test(mapUrl)) return { ok: false, message: "The map link has to start with https://" };
  const r = await addStop({
    stopType: isStopType(typeIn) ? typeIn : "overnight", mapUrl: orNull(mapUrl),
    name, city: orNull(str(f, "city", 80)), state, lat: hasPlace ? latN : null, lng: hasPlace ? lngN : null, phone: orNull(phone),
    website: orNull(website), stalls, hasPaddocks: yesNo(f, "paddocks"), rigParking: yesNo(f, "rig"), hookups: yesNo(f, "hookups"),
    peopleLodging: yesNo(f, "lodging"), priceNote: orNull(str(f, "price", 120)), notes: orNull(str(f, "notes", 1000)),
  });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/travel/stops");
  redirect(`/travel/stops?state=${state}&added=1`);
}

// "We stayed here": one tap with a date. Counts show on the stop for everyone.
export async function addStayAction(f: FormData): Promise<void> {
  const stop = str(f, "stop", 40), on = str(f, "on", 10), note = str(f, "note", 300);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return;
  await addStay(stop, on, orNull(note));
  revalidatePath("/travel/stops");
}

export async function reviewStopAction(f: FormData): Promise<void> {
  const me = await getMe();
  if (!me?.isAdmin) return;
  const to = str(f, "to", 8) === "listed" ? "listed" : "hidden";
  await setStopStatus(str(f, "stop", 40), to);
  revalidatePath("/travel/stops");
  revalidatePath("/travel/stops/review");
}

export async function removeStopAction(f: FormData): Promise<void> {
  await removeStop(str(f, "stop", 40));
  revalidatePath("/travel/stops");
}

// ---- emergency contacts (roadside screen) ----
export async function saveContactAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = str(f, "name", 80);
  const phone = str(f, "phone", 25);
  if (!name) return { ok: false, message: "Type their name." };
  if (!/^[0-9+() .-]{7,25}$/.test(phone)) return { ok: false, message: "Type their phone number, for example 555-123-4567." };
  const { sb } = await db();
  const { error } = await sb.rpc("emergency_contact_save", { p_name: name, p_phone: phone, p_relation: orNull(str(f, "relation", 40)) });
  if (error) {
    console.error("[travel] emergency_contact_save:", error.message);
    return { ok: false, message: /HG_LIMIT/.test(error.message) ? "You have 10 emergency contacts, the most you can keep." : "That didn't save. Check your signal and try again." };
  }
  revalidatePath("/travel/roadside");
  return { ok: true, message: `Saved ${name} as an emergency contact.` };
}

// ---- Coggins / health certificate date, from the trip's papers check ----
export async function addPaperAction(_: FormResult, f: FormData): Promise<FormResult> {
  const tz = await getTz();
  const trip = await getTrip(str(f, "trip", 40));
  const horseId = str(f, "horse", 40);
  const kind = str(f, "kind", 30);
  const date = str(f, "date", 10);
  if (!trip || !trip.animalIds.includes(horseId)) return { ok: false, message: "That horse isn't on this trip." };
  const horse = await getHorse(horseId);
  if (!horse) return { ok: false, message: "That horse isn't on your list any more." };
  if (kind !== "coggins" && kind !== "health_certificate") return { ok: false, message: "Pick Coggins or health certificate." };
  if (!isYmd(date) || date > todayIn(tz)) return { ok: false, message: "Pick the date the test or certificate was done (today or before)." };
  const result = kind === "coggins" ? str(f, "result", 20) : "";
  if (kind === "coggins" && !["negative", "positive", "pending"].includes(result)) return { ok: false, message: "Pick what the Coggins result says." };
  const label = kind === "coggins" ? "Coggins test" : "Health certificate (CVI)";
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again to save." };
  const { error } = await sb.from("care_records").insert({
    created_by: userId, animal_id: horseId, area_code: "travel", kind, occurred_on: date, title: label,
    expires_on: kind === "coggins" ? addDays(date, 365) : addDays(date, 30), details: { from: "trip", ...(result ? { result } : {}) },
  });
  if (error) {
    console.error("[travel] addPaper:", error.message);
    return { ok: false, message: "That didn't save. Check your signal and try again." };
  }
  revalidatePath(`/travel/trips/${trip.id}`);
  return { ok: true, message: `Saved: ${label}, ${longDate(date)}, on ${horse.barnName || horse.name}'s record.` };
}
