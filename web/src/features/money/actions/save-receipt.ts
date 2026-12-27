"use server";
import { removeReceipt } from "@/lib/data/money-extra";
import { setReceipt } from "@/lib/data/money";
import { idIn, text, type Result } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

/** The phone sends the file straight to storage (photos are too big for a form post); this saves where it went. */
export async function saveReceiptPathAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), path = text(f, "path", WORDS.notes);
  if (!id || !path) return { ok: false, message: "That expense is gone." };
  return runSave("save receipt", async () => {
    const set = await setReceipt(id, path);
    if (set.ok) return { message: "Receipt saved." };
    await removeReceipt(path);
    return { error: { message: `HG_RECEIPT: ${set.error.replace(/\.$/, "")}` }, message: "" };
  });
}
