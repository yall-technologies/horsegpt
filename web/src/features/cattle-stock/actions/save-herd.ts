"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { id, say, text, whole, type FormResult } from "../domain/form";
import { after } from "../services/after";
import { target } from "../data/log-target";

const HEAD_MOST = 100_000;
export async function saveHerdAction(_: FormResult, f: FormData): Promise<FormResult> {
  const herd = id(f, "id"), name = text(f, "name", TEXT.name), head = whole(f, "head_only", 0, HEAD_MOST), target = whole(f, "target", 1, WIDE.weight);
  if (!name) return say(false, "Name the herd, like Practice steers or North pasture cows.");
  if (Number.isNaN(head)) return say(false, "Head is a whole number.");
  if (Number.isNaN(target)) return say(false, `Target weight is in pounds, 1 to ${WIDE.weight.toLocaleString("en-US")}.`);
  const r = await change<string>("stock_herd_save", { p_id: herd, p: { name, barn_id: id(f, "barn"), used_for: text(f, "used_for", TEXT.word), place: text(f, "place", TEXT.place), head_only: head, target_weight_lb: target, notes: text(f, "notes", TEXT.body), archived: f.get("archived") === "on" } });
  if (!r.ok || herd) return after(r, "Saved.");
  revalidatePath("/stock", "layout");
  redirect(`/stock/herds/${r.id}`);
}
