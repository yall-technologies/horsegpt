import "server-only";
import { NOT_READ, SENT_BACK_TITLE } from "../domain/paper-filing";
import type { FileAs } from "../domain/uploads-data-shared";
import type { Job, NotDone, Service } from "./job-file";

export type Filed = { filed: true } | NotDone;
export type Read = { model: string | null; ms: number; fields: [] };

/** Nothing is filed from this paper: the member is told why, and the job ends. After the last try it is already ended. */
export async function sendBack(sb: Service, job: Pick<Job, "job_id">, as: FileAs | null, why = NOT_READ, read: Read = { model: null, ms: 0, fields: [] }): Promise<Filed> {
  const { error } = await sb.rpc("paper_send_back", { p_job: job.job_id, p_why: why, p_read: read, p_title: SENT_BACK_TITLE[as ?? "other"] });
  return error ? { error: error.message, retry: true } : { filed: true };
}
