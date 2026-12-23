"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { namePairs, savePairNote, type NamePair } from "@/lib/names-admin";
import { proofLine } from "@/lib/name-proof";
import { parsePairNotes } from "../domain/parse-pair-notes";
import type { AdminState } from "./save-listing-action";

const AT_ONCE = 20;
const PAGE_MAX = 2000;

const side = (name: string | null, results: number | null) => `${name ?? "no name"} (${results ?? 0} results)`;
const line = (p: NamePair, i: number) =>
  `${i + 1}. ${side(p.name_a, p.results_a)} | ${side(p.name_b, p.results_b)} | ${proofLine(p)}`
  + `${p.horse_names?.length ? ` | shared horses: ${p.horse_names.join(", ")}` : ""}${p.held_back ? ` | not joined because: ${p.held_back}` : ""}`;

// The AI reads the proof for the people on this page and leaves a note beside each pair. It never joins anyone: only proof or an admin does.
export async function askAiAboutPairs(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can do this." };
  const page = Math.max(0, Math.min(PAGE_MAX, Number(f.get("page")) || 0));
  try {
    const pairs = (await namePairs("person", "open", page)).filter((p) => !p.ai_says).slice(0, AT_ONCE);
    if (!pairs.length) return { ok: "Every pair of people on this page already has a note." };
    const { output } = await extractJson({
      system: await livePrompt("names.review"), prompt: pairs.map(line).join("\n"), usage: { userId: me.userId },
      parse: (t) => { const o = parseJsonObject(t); return o && Array.isArray(o.notes) ? o : null; },
    });
    const notes = parsePairNotes(output, pairs.length);
    for (const x of notes) {
      const p = pairs[x.n - 1];
      if (p) await savePairNote(p.slug_a, p.slug_b, x.says, x.why);
    }
    revalidatePath("/admin/same-names");
    revalidatePath("/studio/match");
    return { ok: `The AI left a note on ${notes.length} of ${pairs.length} pairs. Nothing was joined.` };
  } catch (e) {
    console.error("names review", e instanceof Error ? e.name : "failed");
    return { error: "The AI didn't answer. Nothing changed. Try again in a minute." };
  }
}
