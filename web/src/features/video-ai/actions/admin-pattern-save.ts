"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { staffPatterns } from "../data/admin-video";
import { readSizes } from "../components/admin/pattern-sizes";
import { str } from "../domain/form";

const PATTERN_KEY = /^[a-z0-9_]{2,40}$/;
const NAME_MAX = 60;
const WORD_MAX = 30;

/** Saves a pattern. A key that isn't in the list makes a new one. */
export async function savePatternAction(f: FormData): Promise<Written<null>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const key = str(f, "key"), name = str(f, "name", NAME_MAX), word = str(f, "turn_word", WORD_MAX), sort = Number(str(f, "sort"));
  if (!PATTERN_KEY.test(key)) return { ok: false, error: "The key is small letters, numbers or _, with no spaces." };
  if (!name || !word || !Number.isInteger(sort)) return { ok: false, error: "Write the name, the turn word and a whole number for the order." };
  const before = (await staffPatterns()).rows.find((p) => p.key === key)?.sizes ?? [];
  const read = readSizes(f, before);
  if ("error" in read) return { ok: false, error: read.error };
  const r = await runWrite<null>("admin_video_pattern_save", {
    p_key: key, p_name: name, p_turn_word: word, p_sizes: read.sizes, p_active: f.get("active") === "on", p_sort: sort, p_reason: gate.reason,
  });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
