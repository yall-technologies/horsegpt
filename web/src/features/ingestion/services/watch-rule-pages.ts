import "server-only";
import { timedJob } from "@core/jobs/timed-job";
import { readPublicPage } from "@core/net/read-public-page";
import { readLiveFlag } from "@core/policy/live-flag";
import { fingerprint } from "../domain/page-fingerprint";

// No new page is started after this long. The rest wait for the next run.
const STOP_AFTER_MS = 200_000;

/** GET /api/cron/rulebook, every hour (web/vercel.json): looks at each rule-book page that is due. One page at a time. */
export const watchRulePagesGet = timedJob("rule pages", async (svc) => {
  const counts = { read: 0, changed: 0, unread: 0, unsaved: 0 };
  // The admin switch scraper_kill, when on, stops every import.
  if (await readLiveFlag("scraper_kill")) return counts;
  const { data, error } = await svc.rpc("svc_rule_pages_due");
  if (error) throw new Error(`pages due not read: ${error.code}`);
  const stopAt = Date.now() + STOP_AFTER_MS;
  for (const due of data as { url: string; timeout_ms: number }[]) {
    if (Date.now() > stopAt) break;
    const page = await readPublicPage(due.url, due.timeout_ms);
    const print = page.bytes.length ? fingerprint(page.type, page.bytes) : { hash: null, excerpt: "" };
    counts[print.hash ? "read" : "unread"] += 1;
    const saved = await svc.rpc("svc_rule_page_read", { p_url: due.url, p_status: page.status, p_hash: print.hash, p_excerpt: print.excerpt });
    if (saved.error) { counts.unsaved += 1; console.error("rule page look not saved", saved.error.code); }
    else if (saved.data === true) counts.changed += 1;
  }
  return counts;
});
