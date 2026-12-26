import "server-only";
import { z } from "zod";
import { findFollowable, followNow, HORSE_TEXT } from "@features/my-horses/server";
import { db } from "@core/data/db";
import { setFollowRow } from "@/lib/data/social";
import { str } from "./kit";
import { define } from "./types";

export const followHorseAction = define({
  key: "follow_horse", label: "Follow a horse", area: "horses", risk: "auto", reach: "private", startsOff: true,
  describe: "Follow a horse on HorseGPT so its news shows for the member. Use its whole registered or barn name.",
  input: z.object({ horse: str(HORSE_TEXT.name) }),
  preview: async (a) => `Follow ${a.horse}`,
  run: async (a) => {
    const { userId } = await db();
    const { rows, failed } = await findFollowable(a.horse);
    const [h, other] = rows;
    if (!h) return { ok: false, error: failed ? "Horses could not be read right now. Try again in a minute." : `No horse page here has the name "${a.horse}". Check the spelling.` };
    if (other) return { ok: false, error: `More than one horse here is called "${a.horse}". Open the right one and tap Follow.` };
    if (userId && (await followNow(h.id, userId)).following) return { ok: false, error: `You already follow ${h.name}.` };
    const done = await setFollowRow("animal", h.id, true);
    return done.ok ? { ok: true, summary: `You now follow ${h.name}`, result: { horse: h.id }, link: `/horses/a-${h.id}` } : { ok: false, error: done.error };
  },
  undo: async (r) => {
    const done = typeof r.horse === "string" ? await setFollowRow("animal", r.horse, false) : null;
    return done?.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Unfollow it on the horse's page." };
  },
});
