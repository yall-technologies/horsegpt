import "server-only";
import { NextResponse } from "next/server";
import { checkAccounts } from "@core/ai";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";
import { aiCheckWords } from "../domain/ai-check-words";

const NOT_ALLOWED = 401;
const NOT_READY = 503;

/** The site's scheduler (web/vercel.json) opens this address. When the time on Settings has passed, it asks every AI account one tiny question. The database keeps the answers and tells the admins. */
export async function checkAiAccountsGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Not allowed" }, { status: NOT_ALLOWED });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: NOT_READY });
  const due = await svc.rpc("svc_ai_accounts_due");
  if (due.error) return NextResponse.json({ error: "Couldn't tell if it's time" }, { status: NOT_READY });
  if (!due.data) return NextResponse.json({ checked: 0 });
  const seen = await checkAccounts();
  const { error } = await svc.rpc("svc_ai_accounts_checked", { p_seen: seen.map((s) => ({ ...s, why: aiCheckWords(s.result) })) });
  if (error) return NextResponse.json({ error: "The check wasn't saved" }, { status: NOT_READY });
  return NextResponse.json({ checked: seen.length, answering: seen.filter((s) => s.result === "ok").length });
}
