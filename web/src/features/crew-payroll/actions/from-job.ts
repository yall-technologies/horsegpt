"use server";
import { after, runDoor } from "@core/data/rows";
import { id, say, type FormResult } from "@core/forms/read";

/** Brings in the members who answered one of your job posts, each one time. */
export async function fromJob(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "job_id");
  if (!job) return say(false, "Pick the job post.");
  const r = await runDoor<number>("crew_from_job", { p_job: job, p_barn: id(f, "barn_id") });
  if (r.ok && Number(r.id) === 0) return say(true, "Nobody new has answered that post.");
  return after(r, r.ok && Number(r.id) === 1 ? "1 person came in." : `${r.ok ? r.id : 0} people came in.`, "/crew/hiring");
}
