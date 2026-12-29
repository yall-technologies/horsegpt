import "server-only";
import { NOT_READ, TOOK_TOO_LONG } from "../domain/paper-filing";
import type { FileAs } from "../domain/uploads-data-shared";
import type { Service } from "./job-file";
import { sendBack } from "./send-back";

type Untold = { job_id: string; file_as: FileAs | null; timed_out: boolean };

/** Every paper whose last try is over ends with a notice, also when its reader ran out of time and couldn't say so itself. The database lets each be told once. */
export async function tellUntold(sb: Service): Promise<void> {
  const { data, error } = await sb.rpc("papers_untold");
  if (error) { console.error("[uploads] papers to tell about:", error.message); return; }
  for (const { job_id, file_as, timed_out } of (data ?? []) as Untold[]) {
    const told = await sendBack(sb, { job_id }, file_as, timed_out ? TOOK_TOO_LONG : NOT_READ);
    if ("error" in told) console.error("[uploads] not told:", told.error);
  }
}
