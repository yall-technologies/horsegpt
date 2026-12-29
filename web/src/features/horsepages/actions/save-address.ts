"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@core/graph/canonical-slugs";
import type { ActionResult } from "@/components/community/action-form";
import { putAddress } from "../data/pages";
import { addressProblem } from "../domain/pages";

export async function saveAddress(_: ActionResult, f: FormData): Promise<ActionResult> {
  const kind = f.get("kind") === "horse" ? "horse" : "page", id = String(f.get("id") ?? "");
  if (!isUuid(id)) return { ok: false, message: addressProblem("HG_NOT_YOURS") };
  const saved = await putAddress(kind, id, String(f.get("address") ?? ""));
  if ("error" in saved) return { ok: false, message: saved.error };
  revalidatePath("/pages");
  return { ok: true, message: "Saved. The new address is shown above." };
}
