"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function splitOwnersAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That expense is gone." };
  return runSave("split with co-owners", async (sb) => {
    const r = await sb.rpc("money_share_out", { p_expense: id });
    return { error: r.error, message: `Split with co-owners (${Number(r.data ?? 0)}). See it under Co-owners.` };
  });
}
