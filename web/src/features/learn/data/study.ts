import "server-only";
import { cache } from "react";
import { ask, askOne } from "./call";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// Reading what one learner keeps: notes, questions under a lesson, cards, the daily review, the goal and streak, certificates and class hours.
export type Note = { id: string; body: string; at_seconds: number | null; shared: boolean; mine: boolean; author_name: string; created_at: string };
export type MyNote = { id: string; body: string; at_seconds: number | null; shared: boolean; place: string; link: string; updated_at: string };
export type Talk = {
  id: string; parent_id: string | null; body: string; mine: boolean; teacher: boolean; author_name: string; pinned: boolean; can_pin: boolean; created_at: string;
};
export type DeckRow = { id: string; title: string; topic: string; card_count: number; mine: boolean; shared: boolean; studying: boolean; due: number; author_name: string };
export type CardRow = { id: string; front: string; back: string };
export type Deck = {
  id: string; title: string; topic: string; shared: boolean; course_id: string | null; mine: boolean; hidden: boolean; author_name: string; studying: boolean; cards: CardRow[];
};
/** One thing due today. A card shows front then back; a question has choices, the right one and why. */
export type Due = { id: string; kind: "card" | "question"; front: string; back: string; choices: string[] | null; answer: number | null; source: string };
export type HabitDay = { day: string; minutes: number; learned: boolean; saved: boolean };
export type Habit = {
  goal_minutes: number; topics: string[]; level: string | null; aim: string | null; set_up: boolean; freezes: number; streak: number; best_streak: number;
  done_today: boolean; today_minutes: number; due: number; week: HabitDay[];
};
export type CertificateState = { lessons: number; done: number; quiz: boolean; best_percent: number | null; need_percent: number; ready: boolean; code: string | null };
export type Certificate = {
  code: string; course_title: string; course_link: string | null; teacher_name: string; learner_name: string; issued_at: string; mine: boolean; shared: boolean;
};
export type MyCertificate = { code: string; course_title: string; issued_at: string; shared: boolean };
export type Credential = {
  id: string; kind: "level" | "certificate" | "hours"; title: string; issuer: string; hours: number | null; earned_on: string; expires_on: string | null;
  file_path: string | null; shared: boolean;
};

export const notesOnLesson = (lesson: string) => ask<Note>("learn_notes_on", { p_lesson: lesson, p_chunk: null });
export const notesOnPassage = (chunk: string) => ask<Note>("learn_notes_on", { p_lesson: null, p_chunk: chunk });
export const myNotes = (q = "") => ask<MyNote>("learn_notes_mine", { p_q: q || null });
export const lessonTalk = (lesson: string) => ask<Talk>("learn_talk_list", { p_lesson: lesson });
export const decks = (opts: { topic?: string | null; course?: string | null } = {}) => ask<DeckRow>("learn_decks_list", { p_topic: opts.topic ?? null, p_course: opts.course ?? null });
export const deck = (id: string) => askOne<Deck>("learn_deck_get", { p_id: id });
export const dueToday = () => ask<Due>("learn_recall_due");
export const habit = cache(() => askOne<Habit>("learn_habit_get"));
export const certificateState = (course: string) => askOne<CertificateState>("learn_certificate_state", { p_course: course });
export const certificate = (code: string) => askOne<Certificate>("learn_certificate_get", { p_code: code });

export async function myCertificates() {
  const sb = await supabaseServer();
  return loadRows<MyCertificate>(sb.from("learn_certificates").select("code, course_title, issued_at, shared").order("issued_at", { ascending: false }));
}
export async function myCredentials() {
  const sb = await supabaseServer();
  return loadRows<Credential>(sb.from("learn_credentials").select("id, kind, title, issuer, hours, earned_on, expires_on, file_path, shared").order("earned_on", { ascending: false }));
}
