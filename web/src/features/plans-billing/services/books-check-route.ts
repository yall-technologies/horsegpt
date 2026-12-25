import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";

const UNAUTHORIZED = 401;
const FAILED = 502;
const NOT_READY = 503;

/** GET /api/cron/books, every night (web/vercel.json): checks the money books and tells admins when something doesn't add up. */
export async function booksCheckGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Not allowed." }, { status: UNAUTHORIZED });
  }
  const svc = supabaseService();
  if (!svc) return Response.json({ error: "Not set up." }, { status: NOT_READY });
  const { data, error } = await svc.rpc("run_books_check");
  if (error) {
    console.error("nightly books check failed", error.code);
    return Response.json({ error: "The books check didn't finish." }, { status: FAILED });
  }
  return Response.json({ problems: data });
}
