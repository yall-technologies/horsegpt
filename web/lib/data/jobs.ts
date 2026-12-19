import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Jobs board (migration 20261217040000_horsegpt_wave5_content.sql).
//   job_list(q, kind, state, mine, before, limit), job_get(id) -> can_contact ok|own|minor|closed|contacted|youth_rule|unavailable
//   job_posts (insert/update own under row security; adults only, no phone or email, 90 days at most)
//   job_contact(job, body) -> message thread id (opens the thread with the poster and sends the first message)
//   job_report(job, reason, note) -> admins' report queue; three reports hide the post

export const JOBS_PAGE = 30;
export type JobRow = {
  id: string; title: string; kind: string; discipline: string | null; city: string | null; state: string | null; pay_text: string | null;
  housing: boolean; expires_on: string; status: "open" | "filled" | "closed" | "hidden" | "expired"; created_at: string;
  poster_name: string | null; page_name: string | null; page_slug: string | null; mine: boolean; contacts: number | null;
};
export type JobFull = JobRow & {
  description: string; min_age: number; reported: boolean;
  can_contact: "ok" | "own" | "minor" | "closed" | "contacted" | "youth_rule" | "unavailable" | "self" | "signed_out";
};
export type JobPage = { id: string; name: string; slug: string };

export async function listJobs(o: { q?: string; kind?: string | null; state?: string | null; mine?: boolean; before?: string | null }): Promise<Loaded<JobRow>> {
  const sb = await supabaseServer();
  return loadRows<JobRow>(sb.rpc("job_list", {
    p_q: o.q || null, p_kind: o.kind || null, p_state: o.state || null, p_mine: Boolean(o.mine), p_before: o.before || null, p_limit: JOBS_PAGE,
  }));
}

export async function getJob(id: string): Promise<{ job: JobFull | null; state: Loaded<JobFull>["state"] }> {
  const sb = await supabaseServer();
  const r = await loadRows<JobFull>(sb.rpc("job_get", { p_id: id }));
  return { job: r.rows[0] ?? null, state: r.state };
}

// Pages I own that a post can be "for" (not youth rider pages).
export async function myJobPages(): Promise<JobPage[]> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return [];
  const r = await loadRows<JobPage>(sb.from("profiles").select("id,name,slug").eq("owner_id", auth.user.id)
    .in("kind", ["farm", "business", "trainer", "organization", "event", "producer"]).eq("is_minor", false).order("name").limit(50));
  return r.rows;
}
