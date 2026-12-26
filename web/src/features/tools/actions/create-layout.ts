"use server";
import { redirect } from "next/navigation";
import { getUnits } from "../data/units";
import { fromTemplate } from "../domain/arena-templates";
import { keepLayout, type ActionResult } from "../services/keep-layout";
import { OFFLINE } from "../domain/form";

/** A new layout from a template (or blank), then opens it. */
export async function createLayoutAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let made: Awaited<ReturnType<typeof keepLayout>>;
  try {
    made = await keepLayout(fromTemplate(String(f.get("template") ?? "blank"), (await getUnits()) === "metric" ? "m" : "ft"));
  } catch { return { ok: false, message: OFFLINE }; }
  if (!("id" in made)) return made;
  redirect(`/arena/${made.id}`);
}
