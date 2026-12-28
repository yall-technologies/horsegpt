"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { addLookToCare } from "@/lib/data/care-looks";
import { getTz } from "@core/config/tz";
import { LONGEST, OFFLINE, type ToolResult, uuidOrNull } from "../domain/form";

// Save a calculator's answer on a horse's record.
const TOOL_KINDS = { weight: { area: "health", label: "Weight" }, body_condition: { area: "health", label: "Body condition score" }, deworm: { area: "vaccines", label: "Deworming dose" } } as const;
export async function saveToolResultAction(horseId: string, kind: string, result: string, details: string): Promise<ToolResult> {
  try {
    const k = (TOOL_KINDS as Record<string, { area: string; label: string }>)[kind];
    const id = uuidOrNull(horseId);
    if (!k || !id) return { ok: false, message: "Pick a horse first." };
    const horse = await getHorse(id);
    if (!horse) return { ok: false, message: "That horse isn't on your list." };
    const text = String(result).trim().slice(0, LONGEST.line);
    if (!text) return { ok: false, message: "Fill in the calculator first." };
    const saved = await addLookToCare({
      animalId: id, area: k.area, kind, title: k.label, date: todayIn(await getTz()),
      details: { result: text, findings: String(details).trim().slice(0, LONGEST.details), source: "tool" },
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/care/[horseId]", "page");
    revalidatePath("/tools/calculators/[slug]", "page");
    return { ok: true, message: `${k.label} saved on ${horse.barnName?.trim() || horse.name}'s record.`, id: saved.id };
  } catch { return { ok: false, message: OFFLINE }; }
}
