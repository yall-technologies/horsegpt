"use server";
import { revalidatePath } from "next/cache";
import { send, type Sent } from "../data/call";
import { dayOf, field, idOf, orNull, rowsOf, ticked, whole, type Told } from "../domain/form";
import { isTopic } from "@/lib/learn-core";

const RELOAD: Told = { error: "Reload the page and try again." };
function told(r: Sent<unknown>, ok: string, go?: string): Told {
  if (!r.ok) return { error: r.error };
  revalidatePath("/learn", "layout");
  return { ok, go };
}

// ---------- notes: lesson_id or chunk_id for a new one, id to change one; body, at_seconds, shared ----------
export async function saveNote(_: Told, f: FormData): Promise<Told> {
  const r = await send("learn_note_save", {
    p_id: idOf(f, "id"), p_lesson: idOf(f, "lesson_id"), p_chunk: idOf(f, "chunk_id"), p_body: field(f, "body"), p_seconds: whole(f, "at_seconds"), p_shared: ticked(f, "shared"),
  });
  if (r.ok) revalidatePath("/rules", "layout");
  return told(r, field(f, "body") ? "Note saved." : "Bookmark saved.");
}
export async function removeNote(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  if (!id) return RELOAD;
  const r = await send("learn_note_remove", { p_id: id });
  if (r.ok) revalidatePath("/rules", "layout");
  return told(r, "Removed.");
}

// ---------- questions under a lesson: lesson_id, parent_id (for an answer), body ----------
export async function addTalk(_: Told, f: FormData): Promise<Told> {
  const lesson = idOf(f, "lesson_id");
  const body = field(f, "body");
  if (!lesson) return RELOAD;
  if (!body) return { error: "Write something first." };
  const parent = idOf(f, "parent_id");
  return told(await send("learn_talk_add", { p_lesson: lesson, p_body: body, p_parent: parent }), parent ? "Answer posted." : "Question posted. The teacher gets a notice in the app.");
}
/** id, and action: remove, pin or unpin. */
export async function talkDo(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const action = field(f, "action");
  if (!id) return RELOAD;
  return told(await send("learn_talk_do", { p_id: id, p_action: action }), action === "pin" ? "Pinned to the top." : action === "unpin" ? "Unpinned." : "Removed.");
}

// ---------- the daily goal: goal, topics (many), level, aim ----------
export async function saveHabit(_: Told, f: FormData): Promise<Told> {
  const goal = whole(f, "goal");
  if (!goal || goal < 1) return { error: "Pick how many minutes a day." };
  return told(await send("learn_habit_set", { p_goal: goal, p_topics: f.getAll("topics").map(String).filter(isTopic), p_level: field(f, "level"), p_aim: field(f, "aim") }), "Saved. Your daily goal is set.", "/learn");
}

// ---------- decks: id to change one; title, topic, shared, course_id, cards as JSON [{ id?, front, back }] ----------
export async function saveDeck(_: Told, f: FormData): Promise<Told> {
  const title = field(f, "title");
  const cards = rowsOf(f, "cards").filter((c): c is { id?: string; front: string; back: string } =>
    typeof c === "object" && c !== null && String((c as { front?: unknown }).front ?? "").trim() !== "" && String((c as { back?: unknown }).back ?? "").trim() !== "");
  if (!title) return { error: "Give the deck a name." };
  if (!cards.length) return { error: "Add at least one card with a front and a back." };
  const r = await send<string>("learn_deck_save", {
    p_id: idOf(f, "id"), p_title: title, p_topic: field(f, "topic") || "general", p_shared: ticked(f, "shared"), p_course: idOf(f, "course_id"),
    p_cards: cards.map((c) => ({ id: c.id, front: c.front, back: c.back })),
  });
  return told(r, "Deck saved.", r.ok ? `/learn/cards/${r.data}` : undefined);
}
export async function removeDeck(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_deck_remove", { p_id: id }), "Deck deleted.", "/learn/cards") : RELOAD;
}
/** id, and on: 1 to put its cards in the daily review, 0 to take them out. */
export async function studyDeck(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const on = ticked(f, "on");
  return id ? told(await send("learn_deck_study", { p_id: id, p_on: on }), on ? "Added to your daily review." : "Taken out of your daily review.") : RELOAD;
}
/** Called by the review screen after each card. Answers with the day the card comes back, or a problem. */
export async function answerDue(id: string, right: boolean): Promise<{ next?: string; error?: string }> {
  const r = await send<string>("learn_recall_answer", { p_id: id, p_right: right });
  return r.ok ? { next: r.data } : { error: r.error };
}

// ---------- certificates: course_id ----------
export async function claimCertificate(_: Told, f: FormData): Promise<Told> {
  const course = idOf(f, "course_id");
  if (!course) return RELOAD;
  const r = await send<string>("learn_certificate_claim", { p_course: course });
  return told(r, "Here is your certificate.", r.ok ? `/learn/certificates/${r.data}` : undefined);
}
/** code, and shared: 1 or 0. */
export async function shareCertificate(_: Told, f: FormData): Promise<Told> {
  const on = ticked(f, "shared");
  return told(await send("learn_certificate_share", { p_code: field(f, "code"), p_shared: on }), on ? "Members with the code can check it." : "Only you can see it now.");
}

// ---------- levels, outside certificates and class hours: id, kind, title, issuer, hours, earned_on, expires_on, file_path, shared ----------
export async function saveCredential(_: Told, f: FormData): Promise<Told> {
  const earned = dayOf(f, "earned_on");
  const hours = Number(field(f, "hours"));
  if (!field(f, "title")) return { error: "Write what it is called." };
  if (!earned) return { error: "Pick the day you earned it." };
  if (field(f, "kind") === "hours" && !(hours > 0)) return { error: "Write how many hours it was." };
  return told(await send("learn_credential_save", {
    p_id: idOf(f, "id"), p_kind: field(f, "kind"), p_title: field(f, "title"), p_issuer: field(f, "issuer"), p_hours: hours > 0 ? hours : null, p_earned: earned,
    p_expires: dayOf(f, "expires_on"), p_file: orNull(field(f, "file_path")), p_shared: ticked(f, "shared"),
  }), "Saved.");
}
export async function removeCredential(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_credential_remove", { p_id: id }), "Removed.") : RELOAD;
}
