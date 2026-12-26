"use server";
import { markCourse } from "../data/medicine";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

const MOST = 100_000;

/** How many doses are on hand now. The doses given so far are added back, so the count keeps going down by itself. */
export async function countDosesAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const typed = String(f.get("left") ?? "").trim(), left = Number(typed), given = Number(f.get("given"));
  if (!typed || !Number.isInteger(left) || left < 0 || left + given > MOST) return { ok: false, message: "Type how many doses you have as a whole number." };
  if (!(await markCourse(String(f.get("plan") ?? ""), { supply_doses: left + given }))) return { ok: false, message: "That didn't save. You need Can edit on this horse." };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: `${left} on hand. It counts down as doses are given.` };
}
