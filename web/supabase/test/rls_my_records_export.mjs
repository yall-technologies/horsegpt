// "Download my data" holds every table a member's own rows are in, and only that member's rows.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_records_export.mjs
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

// Tables that name a member but are not theirs to take, each with why. A new table goes in the function or here.
const LEFT_OUT = {
  "in the first half of the file (my_data_export) or added by the app": ["accounts", "profiles", "animals", "follows", "posts", "post_comments", "setup_answers", "add_later", "support_tickets", "support_messages", "data_requests", "reports", "blocks"],
  "staff work and site settings": ["admins", "admin_alerts", "admin_webauthn_credentials", "impersonation_sessions", "ai_usage", "ai_accounts", "ai_helpers", "ai_jobs", "answer_test_runs", "audit_log", "feature_flags", "feature_switches", "prompts",
    "roadmap_items", "edit_registry", "suppressions", "price_changes", "plan_limits", "plans", "sponsors", "user_scope_roles", "report_actions", "system_settings", "refresh_rules", "phone_countries", "help_articles", "format_profiles",
    "knowledge_sources", "news_items", "news_sources", "legal_requests", "outbreak_alerts", "fact_proposals", "fact_disputes", "fact_change_log", "field_corrections", "horse_revisions", "page_revisions", "racing_partnerships", "inviter_corrections",
    "inviter_rollups", "directory_claim_invites", "starter_asks", "research_jobs", "research_log", "office_ledger", "results", "crm_broadcasts", "crm_audience_view"],
  "the app's own plumbing": ["idempotency_keys", "extraction_jobs", "upload_log", "upload_fields", "sport_result_upload_log", "lane2_money_once", "lane2_run_dedupe", "lane2_unclaimed_producers", "barnboss_outbox", "claim_match_queue", "payout_screens",
    "record_reputation", "lane3_cascade_events", "lane3_cascade_log", "lane3_raw_intake", "agent_action_undo", "calendar_occurrences"],
};
const skipped = new Set(Object.values(LEFT_OUT).flat());

const source = (await one(`select prosrc from pg_proc where oid = 'horsegpt.my_records_export()'::regprocedure`)).prosrc;
const parts = [...source.matchAll(/select '(\w+)'(?: as part)?, jsonb_agg\(to_jsonb\(t\) - v_hide\)(?: as rows)? from (\w+)\.(\w+) t where (.+)/g)].map(([, part, schema, table, rule]) => ({ part, schema, table, rule }));

await check("every table that names a member is in the file or left out with a reason", async () => {
  const named = (await rows(`select distinct k.relname as name from pg_class k join pg_attribute a on a.attrelid = k.oid and a.attnum > 0 and not a.attisdropped
     where k.relnamespace = 'horsegpt'::regnamespace and k.relkind in ('r', 'p') and (a.attname in ('user_id', 'owner_id')
        or exists (select 1 from pg_constraint f where f.contype = 'f' and f.conrelid = k.oid and f.confrelid = 'auth.users'::regclass)) order by 1`)).map((r) => r.name);
  const held = new Set(parts.filter((p) => p.schema === "horsegpt").map((p) => p.table));
  const missing = named.filter((n) => !held.has(n) && !skipped.has(n));
  ok(missing.length === 0, `not in the file: ${missing.join(", ")}`);
  ok(parts.length > 200, `only ${parts.length} parts were read`);
});
await check("every part asks for the signed-in member's own rows and nothing wider", async () => {
  const total = source.match(/jsonb_agg\(/g).length;
  ok(parts.length === total, `${parts.length} of ${total} parts understood`);
  for (const p of parts) ok(p.rule.split(" or ").every((r) => /^t\.\w+ = v_(me|link)\)?( p)?$/.test(r.trim())), `${p.part}: ${p.rule}`);
});
await check("a member gets their own care record, expense and barn; a stranger gets none of it; keys stay out", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.care_records (barn_id, animal_id, area_code, kind, title, created_by) values ($1, $2, 'health', 'vet_visit', 'Spring shots', $3)`, [w.barn, w.dash, w.O.id]);
  const mine = (await one(`select horsegpt.my_records_export() as d`)).d;
  ok(mine.care_records?.length === 1 && mine.care_records[0].title === "Spring shots", JSON.stringify(mine.care_records));
  ok(mine.care_invites?.length > 0 && mine.care_invites.every((i) => !("code" in i)), "an invite code is in the file");
  await as("authenticated", w.X.id);
  const theirs = JSON.stringify((await one(`select horsegpt.my_records_export() as d`)).d);
  for (const id of [w.barn, w.dash, w.O.id, "Spring shots"]) ok(!theirs.includes(id), `a stranger's file holds ${id}`);
});
await check("signed out, there is no file", async () => {
  await as("anon", null);
  await mustFail(`select horsegpt.my_records_export()`, [], /permission denied/);
  await asOwner();
});
await finish();
