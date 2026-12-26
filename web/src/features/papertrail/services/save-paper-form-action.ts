"use server";
import { revalidatePath } from "next/cache";
import { adminRpc } from "@core/admin/admin-rpc";
import type { FormState } from "@features/admin-support";
import { checkPaperForm, parseLines } from "../domain/form-lines";

const WORDS = {
  HG_BAD_KIND: "Pick a kind from the list.",
  HG_BAD_FIELDS: "Check the list of lines.",
  HG_NOT_FOUND: "That list is gone. Reload the page.",
  "23505": "Another list already has that name.",
};

/** Saves one kind of paper and its lines. No id makes a new one. */
export async function savePaperFormAction(_: FormState, f: FormData): Promise<FormState> {
  const name = String(f.get("name") ?? "").trim();
  const lines = parseLines(String(f.get("fields") ?? ""));
  if (!lines) return { error: "Reload the page and try again." };
  const problem = checkPaperForm(name, lines);
  if (problem) return { error: problem };
  const res = await adminRpc(f, (sb, reason) => sb.rpc("admin_paper_form_save", {
    p_id: String(f.get("id") ?? "") || null, p_kind: String(f.get("kind") ?? ""), p_name: name,
    p_fields: lines, p_active: f.get("active") === "true", p_reason: reason,
  }), WORDS);
  if ("error" in res) return { error: res.error };
  revalidatePath("/admin/papers");
  return { done: "Saved." };
}
