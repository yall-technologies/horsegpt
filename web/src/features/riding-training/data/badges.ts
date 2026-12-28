import "server-only";
// My badges. The database works them out from my own records and remembers the day each was earned.
// It says "new" only on the call that saves the badge, so a second load would lose the label: here a badge stays new all of its first day.
import { cache } from "react";
import { getTz } from "@core/config/tz";
import { db, loaded, type Loaded } from "@core/data/db";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { num } from "./rides";

export type BadgeRow = { badge: string; label: string; how: string; at: number; have: number; earnedAt: string | null; isNew: boolean };
type Row = { badge: string; label: string; how: string; at: number | string; have: number | string; earned_at: string | null; is_new: boolean };

export const loadBadges = cache(async (): Promise<Loaded<BadgeRow>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const tz = await getTz();
  const { data, error } = await sb.rpc("ride_badge_board");
  const out = loaded((data ?? []) as Row[], error, "ride_badge_board");
  const today = todayIn(tz);
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({ badge: r.badge, label: r.label, how: r.how, at: num(r.at) ?? 0, have: num(r.have) ?? 0, earnedAt: r.earned_at, isNew: r.is_new || (!!r.earned_at && ymdIn(r.earned_at, tz) === today) })),
  };
});
