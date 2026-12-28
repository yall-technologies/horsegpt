"use server";
import { revalidatePath } from "next/cache";
import { longDate } from "@/lib/care-dates";
import { updateRun } from "../data/runs";
import { OFFLINE, idIn, type ToolResult } from "../domain/form";
import { formatMs } from "../domain/runs";
import { readRun } from "../services/read-run";

const no = (message: string) => ({ ok: false as const, message });

/** Fix a saved run: the same form, with typed times. Where it was timed stays as it was. */
export async function updateRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  try {
    const id = idIn(f);
    if (!id) return no("That run isn't on your list.");
    const run = await readRun(f, "manual");
    if ("ok" in run) return run;
    const r = await updateRun(id, run);
    if (!r.ok) return no(r.error);
    revalidatePath("/tools/runs", "layout");
    return { ok: true, id, message: `Changed: ${formatMs(run.ms)} s, ${longDate(run.date)}.` };
  } catch { return no(OFFLINE); }
}
