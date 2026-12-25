import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { DuePush } from "../domain/push-message";
import { pushKeys } from "./push-keys";
import { sendDueEmails } from "./send-due-emails";
import { sendPush } from "./send-push";

const BATCH = 50;
const STOP_AFTER_MS = 40_000;
const UNAUTHORIZED = 401;
const NOT_READY = 503;

/** POST /api/push/send. The database calls this with its own wake word when notices are waiting for members' phones or email. */
export async function pushSendPost(req: Request) {
  const sb = supabaseService();
  if (!sb) return Response.json({ error: "Not set up." }, { status: NOT_READY });
  const word = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const known = await sb.rpc("svc_push_word_ok", { p_word: word });
  if (known.error) return Response.json({ error: "Not set up." }, { status: NOT_READY });
  if (known.data !== true) return Response.json({ error: "Not allowed." }, { status: UNAUTHORIZED });
  const emails = await sendDueEmails(sb);
  const keys = await pushKeys();
  if (!keys) return Response.json({ error: "Not set up." }, { status: NOT_READY });

  const counts = { sent: 0, gone: 0, drop: 0, retry: 0 };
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
  return Response.json({ ...counts, emails });
}
