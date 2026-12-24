import { giveDoseAction } from "@/app/(app)/health/meds-actions";
import { getOfflineMember } from "@core/offline/member";
import type { DoseInput } from "@/lib/dose-input";
import { dropDose, keepDose, type DoseJob } from "@/lib/offline/dose-box";

export type DoseResult = { ok: boolean; message: string; warn?: boolean };
const NOT_SAVED = "No signal, and this phone wouldn't keep it. Nothing was saved: write it down and try again.";
const KEPT = "Saved on this phone. It sends by itself when there's signal.";

/** Sends one dose. Without an answer from the server it stays in the box and nothing is lost. */
export async function sendDose(job: DoseJob): Promise<DoseResult & { waiting?: boolean }> {
  let r: Awaited<ReturnType<typeof giveDoseAction>>;
  try { r = await giveDoseAction({ ...job.dose, clientRef: job.id, member: job.member }); } catch { return { ok: false, message: KEPT, waiting: true }; }
  if (r.retry) return { ok: false, message: KEPT, waiting: true };
  return r;
}

/** Keeps the dose on the phone first, then sends it: closing the app or losing signal in between loses nothing. */
export async function saveDose(dose: DoseInput, what: string): Promise<DoseResult> {
  const job: DoseJob = { id: crypto.randomUUID(), member: getOfflineMember() ?? "", what, dose };
  const kept = await keepDose(job).then(() => job.member !== "", () => false);
  const r = await sendDose(job);
  if (r.waiting) return kept ? { ok: true, message: KEPT } : { ok: false, message: NOT_SAVED };
  if (kept) await dropDose(job.id).catch(() => undefined);
  return r;
}
