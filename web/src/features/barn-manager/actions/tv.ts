"use server";
import { cookies } from "next/headers";
import { liveNumbers } from "@core/policy/live";
import { supabaseService } from "@core/supabase/service";
import { isYmd } from "@/lib/care-dates";
import { visitorKey } from "../services/visitor-key";
import type { TvState } from "../domain/tv";

// The barn TV has nobody signed in. It holds one long random secret in a cookie the page can't read,
// and the database hands the board only to a secret that somebody with edit access, who may see every horse, paired.
const COOKIE = "barn_tv";
const DAY_SECONDS = 86_400;
const DOWN: TvState = { state: "down" };

async function begin(): Promise<TvState> {
  const sb = supabaseService();
  if (!sb) return DOWN;
  const [{ data, error }, { barn_screen_days }] = await Promise.all([sb.rpc("barn_screen_start", { p_visitor: await visitorKey() }), liveNumbers(["barn_screen_days"])]);
  const made = data as { code?: string; secret?: string } | null;
  if (error || !made?.code || !made.secret) return error?.message.includes("HG_OFF") ? { state: "off" } : DOWN;
  (await cookies()).set(COOKIE, made.secret, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/tv", maxAge: barn_screen_days * DAY_SECONDS });
  return { state: "waiting", code: made.code };
}

/** What the TV shows right now. A new TV, or one that was disconnected, gets a new code. */
export async function readTv(day: string): Promise<TvState> {
  const secret = (await cookies()).get(COOKIE)?.value;
  const sb = supabaseService();
  if (!sb || !isYmd(day)) return DOWN;
  if (!secret) return begin();
  const { data, error } = await sb.rpc("barn_screen_read", { p_secret: secret, p_date: day });
  if (error) return DOWN;
  const now = data as TvState;
  return now.state === "gone" ? begin() : now;
}
