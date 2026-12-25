import { checkInAction } from "@/app/(app)/producer/office-actions-run";
import type { OfficeResult } from "@/components/producer/office-form";
import { dropCheckIn, keepCheckIn, type CheckInJob } from "@/lib/offline/checkin-box";
import { gateAnswer, type GateRow } from "@/lib/offline/gate-words";
import { getOfflineMember } from "@core/offline/member";

const NOT_KEPT = "No signal, and this phone wouldn't keep it. Write the number down and check them in later.";

/** The answer, and the number it is about: the gate may already be typing the next one. */
type Checked = (NonNullable<OfficeResult> & { kept?: boolean }) | null;
export type GateResult = (NonNullable<Checked> & { sent: string }) | null;

/** Asks the server. Null means it never answered. */
async function ask(event: string, code: string): Promise<OfficeResult> {
  const f = new FormData();
  f.set("event", event);
  f.set("code", code);
  try { return await checkInAction(null, f); } catch { return null; }
}

/** One tap or scan at the gate. With no answer from the server it waits on the phone, and the gate still hears who it is. */
export async function saveCheckIn(event: string, raw: string, roster: readonly GateRow[]): Promise<GateResult> {
  const answer = await checkIn(event, raw, roster);
  return answer && { ...answer, sent: raw };
}

async function checkIn(event: string, raw: string, roster: readonly GateRow[]): Promise<Checked> {
  const local = gateAnswer(raw, roster);
  const answer = await ask(event, raw);
  if (answer) return answer;
  const member = getOfflineMember();
  if (!local) return { ok: false, message: "Type the back number or entry code, or scan the rider's QR." };
  const kept = member ? await keepCheckIn({ id: `${event}:${local.code}`, member, event, code: local.code, who: local.who }).then(() => true, () => false) : false;
  return kept ? { ok: local.ok, message: local.message, kept } : { ok: false, message: NOT_KEPT };
}

/** Sends one that waited. A clear no from the server stays on the list with its reason, so nobody is lost. */
export async function sendCheckIn(job: CheckInJob): Promise<void> {
  const answer = await ask(job.event, job.code);
  if (!answer) return;
  if (answer.ok) await dropCheckIn(job.id);
  else await keepCheckIn({ ...job, problem: answer.message });
}
