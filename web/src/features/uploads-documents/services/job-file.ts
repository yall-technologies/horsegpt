import "server-only";
import { plainPath } from "@core/supabase/plain-path";
import type { supabaseService } from "@core/supabase/service";
import { BUCKET } from "../domain/uploads-data-shared";

export type Service = NonNullable<ReturnType<typeof supabaseService>>;
export type Job = { job_id: string; upload_id: string; file_path: string; mime_type: string; size_bytes: number };
export type NotDone = { error: string; retry: boolean; aiDown?: boolean; noAi?: boolean };
export const NO_AI: NotDone = { error: "no AI is allowed or reachable", retry: true, noAi: true };

/** The stored file of one job in line. */
export async function jobFile(sb: Service, job: Job): Promise<Uint8Array | NotDone> {
  if (!plainPath(job.file_path)) return { error: "file address not allowed", retry: false };
  const { data, error } = await sb.storage.from(BUCKET).download(job.file_path);
  if (error || !data) return { error: `file not downloaded: ${error?.message ?? "empty"}`, retry: !/not found/i.test(error?.message ?? "") };
  return new Uint8Array(await data.arrayBuffer());
}
