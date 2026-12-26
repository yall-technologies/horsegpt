import "server-only";
// My badges. The database works them out from my own records and remembers the day each was earned.
import { cache } from "react";
import { db, loaded, type Loaded } from "@core/data/db";
import { num } from "./rides";

export type BadgeRow = { badge: string; label: string; how: string; at: number; have: number; earnedAt: string | null; isNew: boolean };
type Row = { badge: string; label: string; how: string; at: number | string; have: number | string; earned_at: string | null; is_new: boolean };

export const loadBadges = cache(async (): Promise<Loaded<BadgeRow>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("ride_badge_board");
  const out = loaded((data ?? []) as Row[], error, "ride_badge_board");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({ badge: r.badge, label: r.label, how: r.how, at: num(r.at) ?? 0, have: num(r.have) ?? 0, earnedAt: r.earned_at, isNew: r.is_new })),
  };
});
