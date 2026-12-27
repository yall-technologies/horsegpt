"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function removeTrip(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That trip is gone." };
  return runSave("remove trip", async (sb) => {
    const { data, error } = await sb.from("expenses").delete().eq("id", id).eq("vendor", "Mileage").select("id");
    if (!error && !data?.length) return { error: { message: "HG_NOT_FOUND: that trip is gone" }, message: "" };
    return { error, message: "Trip removed." };
  });
}
