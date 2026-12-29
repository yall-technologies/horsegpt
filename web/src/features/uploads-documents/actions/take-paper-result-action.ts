"use server";
import { revalidatePath } from "next/cache";
import { cogginsPaper } from "../services/coggins-paper";
import { cogginsRecords } from "../services/coggins-records";
import { setCogginsResult } from "../services/set-coggins-result";

const UUID = /^[0-9a-f-]{36}$/i;

/** A paper and the Coggins record of the same day disagree: the member says the paper is right, so the record takes its result. */
export async function takePaperResultAction(uploadId: string, horseId: string): Promise<{ ok: boolean }> {
  if (!UUID.test(uploadId) || !UUID.test(horseId)) return { ok: false };
  const paper = await cogginsPaper(uploadId, horseId);
  if (!paper || paper === "none" || !paper.checked.ok || !paper.checked.result) return { ok: false };
  const kept = await cogginsRecords(horseId, paper.checked.testDate);
  if (!kept?.length || !(await setCogginsResult(kept.map((k) => k.id), paper.checked.result))) return { ok: false };
  for (const path of ["/health/shots", "/health/coggins", `/horses/a-${horseId}`]) revalidatePath(path);
  return { ok: true };
}
