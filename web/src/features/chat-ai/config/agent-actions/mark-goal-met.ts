import "server-only";
import { z } from "zod";
import { listGoals, setGoalDone } from "@features/riding-training/server";
import { str, isErr, pickByWords } from "./kit";
import { define } from "./types";

export const markGoalMetAction = define({
  key: "mark_goal_met", label: "Mark a goal met", area: "riding", risk: "auto", reach: "private",
  describe: "Mark one of the member's open riding or training goals as met (done). Name it by its title words.",
  input: z.object({ goal: str(200).describe("The goal's title words, e.g. 'run a 1D'") }),
  preview: async (a) => `Mark your goal "${a.goal}" met`,
  run: async (a) => {
    const { rows, failed } = await listGoals();
    if (failed) return { ok: false, error: "Your goals could not be read right now. Try again in a minute." };
    const g = pickByWords(rows.filter((r) => !r.done_at), a.goal, "open goals");
    if (isErr(g)) return { ok: false, error: g.error };
    const r = await setGoalDone(g.id, true);
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Marked your goal "${g.title}" met`, result: { table: "rider_goals", id: g.id }, link: "/goals" };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await setGoalDone(r.id, false);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Reopen it on the Goals page." };
  },
});
