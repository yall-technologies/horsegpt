"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Puts a client away (their invoices stay), or brings them back. */
export async function archiveClient(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const back = f.get("back") === "1";
  if (!id) return { ok: false, message: "That client is gone." };
  return runSave("client put away", async (sb) => {
    const { error } = await sb.from("money_clients").update({ archived_at: back ? null : new Date().toISOString() }).eq("id", id);
    return { error, message: back ? "Brought back." : "Put away." };
  });
}
