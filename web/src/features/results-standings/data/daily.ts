import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { supabaseService } from "@core/supabase/service";
import { bestRules } from "@/lib/data/best-rules";
import { eventPlacings, findEvents } from "@/lib/data/results-read";
import { questionFrom, showsToAsk, type Question } from "../domain/daily-question";

type Row = { question: Question; answer: number };
const TRIES = 10;
const SPORT = "barrel_racing";
const SPORT_NAME = "Barrel racing";
// The newest shows of a year come first, and those of this year may not have run yet: the years before always have.
const YEARS_BACK = [0, 1, 2];
const SHOWS_A_YEAR = 60;
const YEAR_END = 4;

const saved = async (day: string, columns = "question, answer"): Promise<Row | null> => {
  const { data } = (await supabaseService()?.from("result_questions").select(columns).eq("asked_on", day).maybeSingle()) ?? { data: null };
  return data as unknown as Row | null;
};

/** The day's question. The first member to open it makes it, and the database keeps one per day, so everybody gets the same. */
export const questionOf = cache(async (day: string): Promise<Row | null> => {
  const known = await saved(day);
  if (known) return known;
  const svc = supabaseService();
  if (!svc) return null;
  const year = Number(day.slice(0, YEAR_END));
  const [rules, ...years] = await Promise.all([bestRules(), ...YEARS_BACK.map((back) => findEvents({ discipline: SPORT, year: year - back, limit: SHOWS_A_YEAR }))]);
  const shows = showsToAsk(day, SPORT_NAME, years.flatMap((y) => (y.ok ? y.data : [])));
  for (const show of shows.slice(0, TRIES)) {
    const lines = await eventPlacings(show.src, show.ref);
    const made = lines.ok ? questionFrom(day, show, lines.data, { name: SPORT_NAME, rules }) : null;
    if (!made) continue;
    const { error } = await svc.from("result_questions").upsert({ asked_on: day, ...made }, { onConflict: "asked_on", ignoreDuplicates: true });
    if (error) { console.error("daily question", error.message); return null; }
    // React answers the same read twice in one page from memory, and that answer was "none yet". Another column makes it a new read.
    return saved(day, "question, answer, asked_on");
  }
  console.error("daily question: none could be made", day, `${shows.length} shows, ${years.filter((y) => !y.ok).length} years not read`);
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
