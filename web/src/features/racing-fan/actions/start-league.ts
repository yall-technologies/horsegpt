"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { isYmd } from "@/lib/care-dates";
import type { ActionResult } from "@/components/community/action-form";
import { ABOUT_MAX, HORSE_MAX, LIVES_MAX, NAME_MAX, TRACK_MAX, TYPE_MAX } from "../config/limits";
import { GAMES } from "../domain/league";
import { idIn, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** Start a league, a fan club or a watch party. It's a group underneath, so invites, chat and reports are the group's own. */
export async function startLeague(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const [kind, name, game, from, to] = [text(f, "kind"), text(f, "name", NAME_MAX), text(f, "game"), text(f, "from"), text(f, "to")];
  const lives = Number(text(f, "lives") || 1), fan = text(f, "fan_name", HORSE_MAX), fanKind = text(f, "fan_kind");
  if (name.length < 2) return { ok: false, message: "Give it a name." };
  if (kind === "league") {
    if (!Object.hasOwn(GAMES, game)) return { ok: false, message: "Pick how the league is played." };
    if (!isYmd(from) || !isYmd(to) || to < from) return { ok: false, message: "Pick a first and a last day. The last day can't be before the first." };
    if (!Number.isInteger(lives) || lives < 1 || lives > LIVES_MAX) return { ok: false, message: `Lives are 1 to ${LIVES_MAX}.` };
    if (game === "last_standing" && !(await readLiveFlag("race_best_pick"))) return { ok: false, message: "Last one standing goes by best picks, and those are switched off right now. Pick another way to play." };
  } else if (kind === "club") {
    if (!fan || !["horse", "rider"].includes(fanKind)) return { ok: false, message: "Say which horse or rider the club is for." };
  } else if (kind !== "watch" || !isYmd(from)) return { ok: false, message: "Pick the day you'll watch." };
  const { sb } = await db();
  const { data, error } = await sb.rpc("race_league_start", {
    p_name: name, p_kind: kind, p_about: text(f, "about", ABOUT_MAX), p_open: f.get("open") === "1", p_game: game || null, p_starts: from || null, p_ends: to || null, p_lives: lives,
    p_track: text(f, "track", TRACK_MAX) || null, p_discipline: text(f, "discipline", TYPE_MAX) || null, p_fan_kind: fanKind || null, p_fan_name: fan || null, p_last: idIn(f, "last"), p_tz: await getTz(),
  });
  if (error) return /race_leagues_check/.test(error.message) ? { ok: false, message: "A season can run 366 days at most." } : sorry("start league", error);
  revalidatePath("/race-picks/leagues");
  const made = (data as { id: string }[] | null)?.[0];
  redirect(made ? `/race-picks/leagues/${made.id}` : "/race-picks/leagues");
}
