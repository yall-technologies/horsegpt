"use server";
import { runSave } from "../services/run-save";
import { idIn, type Result } from "../domain/form";

/** Puts a person away (their history stays) or brings them back. */
export async function crewAwayAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const away = f.get("away") === "yes";
  if (!id) return { ok: false, message: "That person is gone. Reload the page." };
  return runSave("crew away", async (sb) => {
    const { data, error } = await sb.from("money_crew").update({ archived_at: away ? new Date().toISOString() : null }).eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that person is gone" }), message: away ? "Put away." : "Brought back." };
  });
}
