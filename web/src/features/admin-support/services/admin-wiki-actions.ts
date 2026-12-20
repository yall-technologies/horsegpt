"use server";
import { revalidatePath } from "next/cache";
import { isAdminNow } from "../server/admin";
import { wikiResolve } from "@features/chat-ai/server";
import type { ActionResult } from "@/components/community/action-form";

const BARE_1000 = 1000;
const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

// Decide one correction: keep the fact, use the suggested (or typed) value, or reject the suggestion.
// The database checks admin again; a corrected fact replaces the old one, which is kept and linked.
export async function resolveAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await isAdminNow())) return { ok: false, message: "Only an admin can decide corrections." };
  const id = uuid(f.get("dispute"));
  const outcome = String(f.get("outcome") ?? "");
  const value = String(f.get("value") ?? "").trim().slice(0, BARE_1000) || null;
  const note = String(f.get("note") ?? "").trim().slice(0, BARE_1000) || null;
  if (!id || !["upheld", "corrected", "rejected"].includes(outcome)) return { ok: false, message: "Pick what to do." };
  if (outcome === "corrected" && !value) return { ok: false, message: "Type the corrected value." };
  const r = await wikiResolve(id, outcome as "upheld" | "corrected" | "rejected", value, note);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/admin/wiki");
  return { ok: true, message: outcome === "corrected" ? "Corrected. The old value is kept in the history." : outcome === "upheld" ? "Kept. The fact stands." : "Suggestion rejected. The fact is back as it was." };
}
