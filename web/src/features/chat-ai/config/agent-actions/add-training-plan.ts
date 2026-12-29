import "server-only";
import { z } from "zod";
import { callName } from "@/lib/data/care";
import { addPlan, deletePlan as deleteTrainingPlan } from "@/lib/data/ride";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_4 = 4;
const BARE_7 = 7;
const BARE_10 = 10;
const BARE_26 = 26;
const BARE_40 = 40;
const BARE_120 = 120;
const BARE_300 = 300;
export const addTrainingPlanAction = define({
  key: "add_training_plan", label: "Build a training plan", area: "riding", risk: "auto", reach: "private",
  describe: "Save a training plan for the member (private): a title, optional goal and horse, a start date, how many weeks, and the exercises by day of the week (1 = Monday ... 7 = Sunday). Use the member's own exercises; if they ask you to make one up, keep it short and plain.",
  input: z.object({
    title: str(BARE_120), goal: opt(BARE_300), horse: opt(BARE_120).describe("The horse's name, if the plan is for one horse"),
    starts_on: opt(BARE_10).describe("YYYY-MM-DD, or today / tomorrow. Default today"), weeks: z.number().int().min(1).max(BARE_26).default(BARE_4),
    items: z.array(z.object({ day: z.number().int().min(1).max(BARE_7), exercise: str(BARE_120), minutes: z.number().int().min(1).max(BARE_300), note: opt(200) })).min(1).max(BARE_40),
  }),
  preview: async (a) => `Save the training plan "${a.title}" (${a.weeks} weeks, ${a.items.length} exercise${a.items.length === 1 ? "" : "s"} a week)`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const startsOn = a.starts_on ? dayOf(a.starts_on, ctx.today) : ctx.today;
    if (!startsOn) return { ok: false, error: `"${a.starts_on}" isn't a date I can read. Say it like 2027-01-05.` };
    const r = await addPlan({ animalId: h?.id ?? null, title: a.title, goal: a.goal || null, startsOn, weeks: a.weeks,
      // A saved plan counts Monday as 0.
      items: a.items.map((i) => ({ day: i.day - 1, exercise: i.exercise, minutes: i.minutes, ...(i.note ? { note: i.note } : {}) })) });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Saved the training plan "${a.title}"${h ? ` for ${callName(h)}` : ""}, starting ${startsOn}`, result: { table: "training_plans", id: r.id }, link: `/ride/plans/${r.id}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await deleteTrainingPlan(r.id);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Delete it on the Training plans page." };
  },
});
