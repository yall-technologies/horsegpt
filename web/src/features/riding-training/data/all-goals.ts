import "server-only";
// Every goal I have, from both places (rider_goals and the older goals with their own log), with progress.
import { listGoals as listOlder, logsFor } from "@/lib/data/riding";
import { goalProgress as olderProgress, goalRule } from "@/lib/goals";
import { longDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, savedError, type Saved } from "@core/data/db";
import type { OneGoal } from "../domain/all-goals";
import { goalProgress } from "../domain/goal-progress";
import { listLogs } from "./rides";
import { listGoals } from "./rider-goals";
import { getUnits } from "./units";

const ALL_LOGS = 2000;

export async function loadAllGoals(): Promise<{ goals: OneGoal[]; failed: boolean }> {
  const today = todayIn(await getTz());
  const [ride, older, logs, units] = await Promise.all([listGoals(), listOlder({ includeDone: true }), listLogs({ limit: ALL_LOGS }), getUnits()]);
  const mine: OneGoal[] = ride.rows.map((g) => ({
    id: g.id, from: "ride", title: g.title, kind: g.kind, app: g.owner_app ?? "riding", animalId: g.animal_id,
    done: g.done_at !== null, createdAt: g.created_at, endsOn: g.ends_on,
    progress: goalProgress(g, logs.rows, today, units), rule: null, log: null,
  }));
  const rest: OneGoal[] = older.goals.map((g) => {
    const gl = older.logs.get(g.id) ?? [];
    const p = olderProgress(g, logsFor(older.logs, g.id), today);
    return {
      id: g.id, from: "older", title: g.title, kind: "older", app: g.ownerApp, animalId: g.animalId,
      done: g.doneAt !== null, createdAt: g.createdAt, endsOn: g.endsOn,
      progress: { pct: p.pct, met: p.met, words: `${p.current} of ${p.target} ${p.periodLabel}` },
      rule: `${goalRule(g)}${g.source === "rides" ? " · counts rides by itself" : ""}${g.startsOn > today ? ` · starts ${longDate(g.startsOn)}` : ""}`,
      log: g.source === "manual" ? { doneToday: g.counts === "days" && gl.some((l) => l.on === today) } : null,
    };
  });
  return { goals: [...mine, ...rest], failed: ride.failed || older.state === "error" || logs.failed };
}

/** Marks one of the older goals done, or open again. */
export async function markOlderGoal(id: string, done: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id).eq("user_id", userId);
  return error ? savedError(error, "markOlderGoal") : { ok: true, id };
}
