"use server";
import { revalidatePath } from "next/cache";
import { idIn, oneOf, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function removeLineAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), table = oneOf(f, "table", ["expenses", "barnledger_entries"] as const);
  if (!id || !table) return { ok: false, message: "That line is gone." };
  const result = await runSave("remove line", async (sb) => {
    const gone = await sb.from(table).delete().eq("id", id).select("id");
    if (gone.error || !gone.data?.length) return { error: gone.error ?? { message: "HG_NOT_FOUND: that line is gone" }, message: "" };
    return { message: "Removed." };
  });
  if (result?.ok) revalidatePath("/care/[horseId]", "page");
  return result;
}
