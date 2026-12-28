"use server";
import { getLayout } from "../data/arena-layouts";
import { MOST } from "../domain/arena";
import { keepLayout, type ActionResult } from "../services/keep-layout";
import { OFFLINE } from "../domain/form";

export async function copyLayoutAction(id: string): Promise<ActionResult> {
  try {
    const { layout } = await getLayout(id);
    if (!layout) return { ok: false, message: "That layout is gone." };
    const ending = " copy";
    const name = `${layout.name.slice(0, MOST.name - ending.length)}${ending}`;
    const made = await keepLayout({ ...layout, name });
    return "id" in made ? { ok: true, message: `Made "${name}".` } : made;
  } catch { return { ok: false, message: OFFLINE }; }
}
