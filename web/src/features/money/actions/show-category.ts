"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function showCategoryAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), show = f.get("show") === "1";
  if (!id) return { ok: false, message: "That category is gone." };
  return runSave("show or hide category", async (sb) => {
    const r = await sb.from("barnledger_categories").update({ active: show }).eq("id", id).select("id");
    if (r.error || !r.data?.length) return { error: r.error ?? { message: "row-level security" }, message: "" };
    return { message: show ? "Shown again." : "Hidden." };
  });
}
