import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";

type Service = NonNullable<ReturnType<typeof supabaseService>>;
const NOT_ALLOWED = 401;
const FAILED = 502;
const NOT_READY = 503;

/** One timed job as a GET handler: only the scheduler may run it, and a failure is logged and answered as one. */
export function timedJob(name: string, work: (svc: Service) => Promise<object>) {
  return async (req: Request): Promise<Response> => {
    if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ error: "Not allowed" }, { status: NOT_ALLOWED });
    const svc = supabaseService();
    if (!svc) return Response.json({ error: "Server settings are missing" }, { status: NOT_READY });
    try {
      return Response.json(await work(svc));
    } catch (e) {
      console.error(`timed job ${name} failed:`, (e as Error).message);
      return Response.json({ error: "The job didn't finish" }, { status: FAILED });
    }
  };
}
