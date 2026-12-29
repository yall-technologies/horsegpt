"use server";
import { idIn, oneOf, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

const WORDS_FOR = { said_paid: "Marked as paid by you. They get a note to check it.", settled: "Marked settled.", waived: "Let go.", owed: "Marked as still owed." } as const;

/** Says where a co-owner's part of a bill stands. The database decides who may say which. */
export async function markShare(f: FormData): Promise<Result> {
  const id = idIn(f, "share");
  const status = oneOf(f, "status", ["owed", "said_paid", "settled", "waived"] as const);
  if (!id || !status) return { ok: false, message: "That part is gone." };
  return runSave("share mark", async (sb) => {
    const { error } = await sb.rpc("money_share_mark", { p_id: id, p_status: status });
    return { error, message: WORDS_FOR[status] };
  });
}
