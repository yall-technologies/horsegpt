import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { supabaseService } from "@core/supabase/service";
import { eventPlacings, findEvents } from "@/lib/data/results-read";
import { dayNumber, questionFrom, type Question } from "../domain/daily-question";

type Row = { question: Question; answer: number };
const TRIES = 6;
const SPORT = "barrel_racing";

const saved = async (day: string, columns = "question, answer"): Promise<Row | null> => {
  const { data } = (await supabaseService()?.from("result_questions").select(columns).eq("asked_on", day).maybeSingle()) ?? { data: null };
  return data as unknown as Row | null;
};

/** The day's question. The first member to open it makes it, and the database keeps one per day, so everybody gets the same. */
export const questionOf = cache(async (day: string): Promise<Row | null> => {
  const known = await saved(day);
  if (known) return known;
  const svc = supabaseService();
  const shows = await findEvents({ discipline: SPORT });
  if (!svc || !shows.ok) return null;
  const held = shows.data.filter((s) => s.results !== 0);
  const start = dayNumber(day, "show") % Math.max(held.length, 1);
  for (const show of [...held.slice(start), ...held.slice(0, start)].slice(0, TRIES)) {
    const lines = await eventPlacings(show.src, show.ref);
    const made = lines.ok ? questionFrom(day, show, lines.data) : null;
    if (!made) continue;
    const { error } = await svc.from("result_questions").upsert({ asked_on: day, ...made }, { onConflict: "asked_on", ignoreDuplicates: true });
    if (error) { console.error("daily question", error.message); return null; }
    // React answers the same read twice in one page from memory, and that answer was "none yet". Another column makes it a new read.
    return saved(day, "question, answer, asked_on");
  }
  return null;
});

export type Guess = { asked_on: string; choice: number; was_right: boolean };
export async function myGuesses(): Promise<Guess[] | null> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("result_guesses").select("asked_on, choice, was_right").eq("user_id", userId).order("asked_on", { ascending: false });
  if (error) { console.error("guesses", error.message); return null; }
  return (data ?? []) as Guess[];
}
