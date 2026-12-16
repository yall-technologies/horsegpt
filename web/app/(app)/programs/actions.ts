"use server";
import { revalidatePath } from "next/cache";
import { nominate, removeNomination } from "@/lib/data/programs";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
const str = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);

export async function nominateAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const animalId = uuid(f.get("horse"));
  const program = str(f, "program");
  const slug = str(f, "slug");
  const y = str(f, "year", 4);
  const year = /^\d{4}$/.test(y) ? Number(y) : null;
  const number = str(f, "number", 60) || null;
  const paid = str(f, "paid", 10) === "paid" ? "paid" : "unpaid";
  if (!animalId) return { ok: false, message: "Pick one of your horses." };
  if (program.length < 2) return { ok: false, message: "That program wasn't found." };
  const r = await nominate({ animalId, program, year, number, paid });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/programs");
  if (slug) revalidatePath(`/programs/${slug}`);
  return { ok: true, message: `Saved. It's under Your nominations${paid === "unpaid" ? ", and fee due dates show as reminders" : ""}.` };
}

export async function removeNominationAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("id"));
  if (!id) return { ok: false, message: "That nomination wasn't found." };
  const r = await removeNomination(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/programs");
  return { ok: true, message: "Removed." };
}
