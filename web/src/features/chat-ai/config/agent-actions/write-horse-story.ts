import "server-only";
import { z } from "zod";
import { HORSE_TEXT, writeAbout } from "@features/my-horses/server";
import { isErr, str } from "./kit";
import { ownHorse } from "./own-horse";
import { define } from "./types";

export const writeHorseStoryAction = define({
  key: "write_horse_story", label: "Write a horse's About text", area: "horses", risk: "auto", reach: "private", startsOff: true,
  describe: "Save the About text on the member's horse when they ask you to write or rewrite its story, and always in the same answer: a story only typed in the chat is not on the page. Read horse_timeline first and use only facts from there or that the member said; never make up a win, a date or a trait. It replaces what is there.",
  input: z.object({ horse: str(HORSE_TEXT.name), about: str(HORSE_TEXT.story) }),
  preview: async (a) => `Write ${a.horse}'s About text`,
  run: async (a) => {
    const h = await ownHorse(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const done = await writeAbout(h.id, a.about);
    if (!done.ok) return { ok: false, error: done.message };
    return { ok: true, summary: `Wrote ${h.call}'s About text`, result: { id: h.id, before: done.before }, link: `${h.page}?tab=story` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const back = await writeAbout(r.id, typeof r.before === "string" ? r.before : null);
    return back.ok ? { ok: true } : { ok: false, error: back.message };
  },
});
