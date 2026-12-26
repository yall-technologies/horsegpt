import "server-only";
import { z } from "zod";
import { readStructured } from "@core/ai/read-structured";
import { liveText } from "@core/policy/live";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { getMe } from "@core/supabase/server";
import { moreSwitches } from "../data/more-switches";
import { DESCRIBE, HELP_FAILED, HELP_OFF, type Help } from "../domain/help";

const ALT_MAX = 300, BIGGEST = 4_194_304;

/** Words for people who can't see a photo. The member reads them before they go on the post. */
export async function describePhoto(photo: File): Promise<Help> {
  const me = await getMe();
  if (!me || !(await moreSwitches()).help) return { ok: false, error: HELP_OFF };
  if (!photo.type.startsWith("image/") || photo.size > BIGGEST) return { ok: false, error: "That photo is too big for the AI to look at." };
  const stop = await aiReaderStop();
  if (stop) return { ok: false, error: stop };
  try {
    const { output } = await readStructured({ system: `${await liveText("social_ai_prompt")}\n${DESCRIBE}`, schema: z.object({ words: z.string().min(1) }), usage: { userId: me.userId },
      messages: [{ role: "user", content: [{ type: "text", text: "The photo:" }, { type: "file", data: new Uint8Array(await photo.arrayBuffer()), mediaType: photo.type }] }] });
    return { ok: true, text: output.words.slice(0, ALT_MAX) };
  } catch (e) {
    console.error("describe photo", e instanceof Error ? e.message : e);
    return { ok: false, error: HELP_FAILED };
  }
}
