import "server-only";
import { z } from "zod";
import { addGoal, deleteGoal } from "@features/riding-training/server";
import { GOAL_KINDS, type GoalKind } from "@features/riding-training";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_120 = 120;
const BARE_100000 = 100000;
export const addGoalAction = define({
  key: "add_goal", label: "Set a goal", area: "riding", risk: "auto", reach: "private",
  describe: `Set any goal the member names (riding, training, or getting something done like "all my horses in the app"); it shows on Goals and Today. kind is one of: ${GOAL_KINDS.map((k) => k[0]).join(", ")}.`,
  input: z.object({ kind: z.enum(GOAL_KINDS.map((k) => k[0]) as [string, ...string[]]), title: str(BARE_120), target: z.number().min(0).max(BARE_100000).optional(), horse: opt(BARE_120), ends_on: opt(BARE_10) }),
  preview: async (a) => `Set goal: ${a.title}`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const r = await addGoal({ animalId: h?.id ?? null, kind: a.kind as GoalKind, title: a.title, target: a.target ?? null, startsOn: ctx.today, endsOn: dayOf(a.ends_on, ctx.today) && a.ends_on ? dayOf(a.ends_on, ctx.today) : null });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Set goal: ${a.title}`, result: { table: "rider_goals", id: r.id }, link: "/goals" };
  },
  undo: async (r) => { const x = await deleteGoal(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
});
