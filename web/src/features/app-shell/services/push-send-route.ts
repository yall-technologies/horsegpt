import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";
import type { DuePush } from "../domain/push-message";
import { pushKeys } from "./push-keys";
import { sendPush } from "./send-push";

const BATCH = 50;
const STOP_AFTER_MS = 40_000;
const UNAUTHORIZED = 401;
const NOT_READY = 503;

/** GET /api/push/send, every minute (web/vercel.json): sends the alerts waiting for members' phones. */
export async function pushSendGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Not allowed." }, { status: UNAUTHORIZED });
  }
  const sb = supabaseService();
  if (!sb) return Response.json({ error: "Not set up." }, { status: NOT_READY });
  const keys = await pushKeys();
  if (!keys) return Response.json({ error: "Not set up." }, { status: NOT_READY });

  const counts = { sent: 0, gone: 0, refused: 0, retry: 0 };
  const stopAt = Date.now() + STOP_AFTER_MS;
  while (Date.now() < stopAt) {
    const { data, error } = await sb.rpc("svc_push_claim", { p_limit: BATCH });
    if (error) return Response.json({ error: "Couldn't read what's waiting." }, { status: NOT_READY });
    const due = data as DuePush[];
    await Promise.all(due.map(async (p) => {
      const outcome = await sendPush(p, keys);
      counts[outcome] += 1;
      if (outcome === "retry") return;
      const saved = await sb.rpc("svc_push_result", { p_id: p.id, p_result: outcome });
      if (saved.error) console.error("phone alert result not saved", saved.error.code);
    }));
    if (due.length < BATCH) break;
  }
  return Response.json(counts);
}
