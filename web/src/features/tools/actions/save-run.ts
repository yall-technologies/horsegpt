"use server";
import { revalidatePath } from "next/cache";
import { longDate } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { addRun } from "../data/runs";
import { LONGEST, OFFLINE, str, type ToolResult } from "../domain/form";
import { formatMs, patternLabel } from "../domain/runs";
import { readRun } from "../services/read-run";

const no = (message: string) => ({ ok: false as const, message });

/** Save a run from the timer or its video (times come as milliseconds) or the form (typed times). */
export async function saveRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  try {
    const asked = str(f, "source", LONGEST.short);
    const source = asked === "timer" || asked === "video" ? asked : "manual";
    const run = await readRun(f, source);
    if ("ok" in run) return run;
    const r = await addRun({ ...run, source });
    if (!r.ok) return no(r.error);
    revalidatePath("/tools/runs");
    const h = run.horseId ? await getHorse(run.horseId) : null;
    return { ok: true, id: r.id, message: `Saved: ${formatMs(run.ms)} s ${patternLabel(run.pattern).toLowerCase()}${h ? ` on ${h.barnName?.trim() || h.name}` : ""}, ${longDate(run.date)}.` };
  } catch { return no(OFFLINE); }
}
