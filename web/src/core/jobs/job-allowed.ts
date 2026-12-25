import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";

/** A timed job may run when the caller holds the cron key, or the word the database keeps for that job. */
export async function jobAllowed(req: Request, job: string): Promise<boolean> {
  const header = req.headers.get("authorization");
  if (cronAuthorized(header, process.env.CRON_SECRET)) return true;
  const word = (header ?? "").replace(/^Bearer /, "");
  if (!word) return false;
  const known = await supabaseService()?.rpc("svc_site_job_ok", { p_job: job, p_word: word });
  return known?.data === true;
}
