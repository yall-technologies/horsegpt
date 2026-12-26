import "server-only";
import { z } from "zod";
import { closeAlert, HORSE_TEXT, openAlert, readAlert } from "@features/my-horses/server";
import { dayOf } from "../../domain/agent-policy";
import { isErr, opt, str } from "./kit";
import { formOf, ownHorse } from "./own-horse";
import { define } from "./types";

export const reportHorseMissingAction = define({
  key: "report_horse_missing", label: "Report a horse missing or stolen", area: "horses", risk: "confirm", reach: "public", startsOff: true,
  describe: "Post the member's horse as missing or stolen so other members can watch for it. Needs where it was last seen.",
  input: z.object({ horse: str(HORSE_TEXT.name), last_seen_at: str(HORSE_TEXT.seenAt), date: opt(HORSE_TEXT.place).describe("Day last seen: YYYY-MM-DD, today or yesterday"), stolen: z.boolean().optional(), details: opt(HORSE_TEXT.alert) }),
  preview: async (a) => {
    const h = await ownHorse(a.horse);
    return isErr(h) ? h : `Post ${h.call} as ${a.stolen ? "stolen" : "missing"}, last seen at ${a.last_seen_at}. Members will see it`;
  },
  run: async (a, ctx) => {
    const h = await ownHorse(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const read = readAlert(formOf({ place: a.last_seen_at, seen: dayOf(a.date, ctx.today) ?? "", kind: a.stolen ? "stolen" : "missing", details: a.details }), ctx.today);
    if (!read.ok) return { ok: false, error: read.message };
    const done = await openAlert(h.id, read.values);
    if (!done.ok) return { ok: false, error: done.message };
    return { ok: true, summary: `Posted ${h.call} as ${read.values.kind}`, result: { animal: h.id }, link: `${h.page}/safety` };
  },
  undo: async (r) => (typeof r.animal === "string" && (await closeAlert(r.animal)) ? { ok: true } : { ok: false, error: "It didn't close. Mark the horse found on its safety page." }),
});
