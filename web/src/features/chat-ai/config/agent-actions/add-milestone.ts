import "server-only";
import { z } from "zod";
import { HORSE_TEXT, readMilestone, storyRules, writeMilestone } from "@features/my-horses/server";
import { dayOf } from "../../domain/agent-policy";
import { deleteRow, isErr, opt, str } from "./kit";
import { formOf, ownHorse } from "./own-horse";
import { define } from "./types";

export const addMilestoneAction = define({
  key: "add_milestone", label: "Add to a horse's story", area: "horses", risk: "auto", reach: "private", startsOff: true,
  describe: "Add something that happened to the member's horse to its story: a first win, first ride, clinic, award, move. Not health care (use log_care).",
  input: z.object({ horse: str(HORSE_TEXT.name), title: str(HORSE_TEXT.title), date: opt(HORSE_TEXT.place).describe("YYYY-MM-DD, today or yesterday"), kind: opt(HORSE_TEXT.kind), note: opt(HORSE_TEXT.milestoneNote) }),
  preview: async (a) => `Add "${a.title}" to ${a.horse}'s story`,
  run: async (a, ctx) => {
    const h = await ownHorse(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const day = dayOf(a.date, ctx.today);
    if (!day) return { ok: false, error: "Say the day like 2026-12-20, today or yesterday." };
    const kind = (await storyRules()).kinds.find((k) => k.toLowerCase() === a.kind?.toLowerCase());
    const read = readMilestone(formOf({ title: a.title, day, kind, note: a.note }), ctx.today);
    if (!read.ok) return { ok: false, error: read.message };
    const done = await writeMilestone(h.id, "", read.values);
    if (!done.ok) return { ok: false, error: done.message };
    return { ok: true, summary: `Added "${read.values.title}" on ${day} to ${h.call}'s story`, result: { table: "horse_milestones", id: done.id }, link: `${h.page}?tab=story` };
  },
  undo: (r) => deleteRow("horse_milestones", r.id),
});
