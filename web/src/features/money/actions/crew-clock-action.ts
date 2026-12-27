"use server";
import { getTz } from "@core/config/tz";
import { runSave } from "../services/run-save";
import { idIn, type Result } from "../domain/form";

/** Brings in the hours a person on the barn team clocked, each stretch once. */
export async function crewClockAction(f: FormData): Promise<Result> {
  const crew = idIn(f, "crew");
  if (!crew) return { ok: false, message: "That person is gone. Reload the page." };
  return runSave("crew clock", async (sb) => {
    const { data, error } = await sb.rpc("money_crew_clock", { p_crew: crew, p_tz: await getTz() });
    return { error, message: Number(data) > 0 ? "Clocked hours are in." : "No new clocked hours to bring in." };
  });
}
