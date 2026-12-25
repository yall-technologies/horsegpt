import "server-only";
import { NextResponse } from "next/server";
import { jobAllowed } from "@core/jobs/job-allowed";
import { readPublicPage } from "@core/net/read-public-page";
import { supabaseService } from "@core/supabase/service";
import { fingerprint } from "../domain/page-fingerprint";

const NOT_ALLOWED = 401;
const NOT_READY = 503;

/** GET /api/cron/rulebook. The database clock calls this when a rule-book page is due for its look. One page at a time. */
export async function watchRulePagesGet(req: Request) {
  if (!(await jobAllowed(req, "rule_pages"))) return NextResponse.json({ error: "Not allowed" }, { status: NOT_ALLOWED });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: NOT_READY });
  const { data, error } = await svc.rpc("svc_rule_pages_due");
  if (error) return NextResponse.json({ error: "Could not read which pages are due" }, { status: NOT_READY });
  const counts = { read: 0, changed: 0, unread: 0, unsaved: 0 };
  for (const due of data as { url: string; timeout_ms: number }[]) {
    const page = await readPublicPage(due.url, due.timeout_ms);
    const print = page.bytes.length ? fingerprint(page.type, page.bytes) : { hash: null, excerpt: "" };
    counts[print.hash ? "read" : "unread"] += 1;
    const saved = await svc.rpc("svc_rule_page_read", { p_url: due.url, p_status: page.status, p_hash: print.hash, p_excerpt: print.excerpt });
    if (saved.error) { counts.unsaved += 1; console.error("rule page look not saved", saved.error.code); }
    else if (saved.data === true) counts.changed += 1;
  }
  return NextResponse.json(counts);
}
