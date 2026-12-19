"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { WHO_MAX, isGiveLevel } from "../domain/access-words";
import { accessTool } from "../services/access-tool";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// S12 "Give access": a member by @name, a preset (vet, farrier, trainer...), an optional other level and end date.
export async function giveAccessAction(form: FormData) {
  const horse = String(form.get("horse") ?? "");
  const back = String(form.get("back") ?? "");
  if (!UUID.test(horse) || !back.startsWith("/horses/")) return;
  const level = form.get("level");
  const end = String(form.get("end") ?? "");
  const r = await accessTool("give", { horse, who: String(form.get("who") ?? "").trim().slice(0, WHO_MAX), preset: String(form.get("preset") ?? ""),
    level: isGiveLevel(level) ? level : null, end: DATE.test(end) ? end : null });
  revalidatePath(back);
  redirect(`${back}?${r.ok ? "done=given" : `error=${encodeURIComponent(r.error)}`}#access`);
}
