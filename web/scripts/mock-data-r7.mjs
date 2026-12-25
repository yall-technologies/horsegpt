// Dev-only sample data for the wave R7 screens (admin, support and safety), used by mock-supabase.mjs.
// Off until GET /__r7?on=1, so other screen sets see the mock exactly as before.
//   /__r7?on=1&admin=1&mode=normal|empty|fail
//     admin=0: the sample member is not an admin (admin pages answer "page not found")
//     mode=empty: every R7 table is empty; mode=fail: every R7 read fails with a server error.
// Served as the real tables (support_tickets, support_messages, data_requests, reports, invite_links, ai_usage,
// feature_switches, knowledge_sources and chunks, answer tests ...) through mock-real.mjs, and the real admin functions
// (admin_find_members, admin_support_reply, admin_data_request_set, admin_ai_usage(p_from, p_to) ...).
// Sample data only: placeholder names on example.test addresses, no real people.
import { randomUUID } from "node:crypto";
import { SCHEMA, rows as tableRows, setRows, tableRequest } from "./mock-real.mjs";

const ME = "00000000-0000-4000-8000-000000000001";
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const ahead = (d) => new Date(Date.now() + d * 86_400_000).toISOString();

let on = false;
let admin = true;
let mode = "normal";

// The R7 tables (their rows are put in the shared store while R7 is on).
const R7_TABLES = ["accounts", "admins", "invite_links", "reports", "inviter_corrections", "support_tickets", "support_messages", "data_requests", "answer_test_questions",
  "answer_test_runs", "answer_test_results", "knowledge_sources", "knowledge_chunks", "support_replies", "ai_usage", "feature_switches", "blocks"];
const KEEP_WHEN_EMPTY = new Set(["accounts", "admins", "support_replies", "answer_test_questions", "feature_switches"]);
const R7_RPCS = new Set(["admin_find_members", "admin_set_member_status", "admin_audit_log", "admin_ai_usage", "admin_1099_summary", "admin_money_records", "admin_support_tickets", "admin_support_reply",
  "admin_data_requests", "admin_data_request_set", "support_ticket_create", "support_ticket_reply", "support_ticket_close", "data_request_create",
  "admin_reports", "admin_report_log", "invite_list", "revoke_invite", "invite_chain", "admin_correct_inviter", "admin_resolve_report", "my_blocks", "blocked_by_me",
  "member_lookup", "member_card", "my_data_export"]);

function seed() {
  const people = [
    [ME, 1024, "Sample", "Rider", "active", 400, null, "sample.rider@example.test"],
    [U(2), 1, "Sample", "Founder", "active", 900, null, "founder@example.test"],
    [U(3), 12, "Sample", "Inviter", "active", 700, U(2), "inviter@example.test"],
    [U(4), 1031, "Casey", "Example", "active", 30, ME, "casey@example.test"],
    [U(5), 1032, "Jordan", "Placeholder", "frozen", 20, U(3), "jordan@example.test"],
    [U(6), 1033, "Riley", "Sample-Barnes", "active", 50, U(3), "riley@example.test"],
    [U(7), 1034, "Morgan", "Testcase", "active", 2, ME, "morgan.with.a.long.address@sample-ranch.example.test"],
    [U(8), 1035, "Avery", "Demo", "banned", 200, U(2), "avery@example.test"],
  ];
  const accounts = people.map(([user_id, member_no, first_name, last_name, status, h, invited_by]) => ({
    user_id, member_no, first_name, last_name, status, created_at: ago(h), invited_by,
    city: user_id === ME ? "Weatherford" : "Sample town", residence_state: "TX", roles: user_id === ME ? ["rider", "farm", "breeder"] : ["rider"],
    setup_done_at: user_id === U(7) ? null : ago(h - 1), photo_path: null }));
  const emails = Object.fromEntries(people.map((p) => [p[0], p[7]]));
  const invite_links = [
    { id: randomUUID(), code: "sampleCodeA1b2", created_by: ME, label: "Met at the Ogden barrel race", channel: "text", created_at: ago(40), sent_at: ago(40), opened_at: ago(35), used_at: ago(30), used_by: U(4), revoked_at: null, expires_at: ahead(25), email: "casey@example.test" },
    { id: randomUUID(), code: "sampleCodeC3d4", created_by: ME, label: null, channel: "copy", created_at: ago(5), sent_at: ago(5), opened_at: ago(3), used_at: ago(2), used_by: U(7), revoked_at: null, expires_at: ahead(29), email: "morgan.with.a.long.address@sample-ranch.example.test" },
    { id: randomUUID(), code: "sampleCodeE5f6", created_by: U(3), label: "Vet clinic front desk", channel: "email", created_at: ago(20), sent_at: ago(20), opened_at: null, used_at: null, used_by: null, revoked_at: null, expires_at: ahead(29), email: "frontdesk@sample-clinic.example.test" },
    { id: randomUUID(), code: "sampleCodeG7h8", created_by: U(3), label: null, channel: "copy", created_at: ago(24 * 40), sent_at: null, opened_at: null, used_at: null, used_by: null, revoked_at: null, expires_at: ago(24 * 10), email: "old.invite@example.test" },
    { id: randomUUID(), code: "sampleCodeI9j0", created_by: U(2), label: "Sent twice by mistake", channel: "copy", created_at: ago(60), sent_at: null, opened_at: null, used_at: null, used_by: null, revoked_at: ago(59), expires_at: ahead(28), email: "duplicate@example.test" },
    { id: randomUUID(), code: "sampleCodeK1l2", created_by: null, label: "Setup", channel: "copy", created_at: ago(950), sent_at: null, opened_at: ago(920), used_at: ago(900), used_by: U(2), revoked_at: null, expires_at: ago(200), email: "founder@example.test" },
  ];
  const reports = [
    { id: randomUUID(), reporter: ME, target_kind: "profile", target_id: U(101), target_owner: U(6), target_label: "Sample Quick Sale Horses", target_href: "/profiles/cedar-draw-performance-horses",
      reason: "spam", note: "Same sale post on every page, with a phone number to text for a deposit.", status: "open", created_at: ago(5), resolved_at: null, reporter_name: "Sample Rider", owner_name: "Riley Sample-Barnes" },
    { id: randomUUID(), reporter: U(4), target_kind: "profile", target_id: U(101), target_owner: U(6), target_label: "Sample Quick Sale Horses", target_href: "/profiles/cedar-draw-performance-horses",
      reason: "fake", note: null, status: "open", created_at: ago(3), resolved_at: null, reporter_name: "Casey Example", owner_name: "Riley Sample-Barnes" },
    { id: randomUUID(), reporter: U(7), target_kind: "animal", target_id: U(102), target_owner: U(5), target_label: "Sample horse with a very long registered name to test wrapping", target_href: null,
      reason: "minor", note: "The page shows a young rider's full name and school.", status: "open", created_at: ago(1), resolved_at: null, reporter_name: "Morgan Testcase", owner_name: "Jordan Placeholder" },
    { id: randomUUID(), reporter: ME, target_kind: "member", target_id: U(8), target_owner: U(8), target_label: "Avery Demo", target_href: "/members/1035",
      reason: "harassment", note: "Rude messages after a show.", status: "hidden", created_at: ago(220), resolved_at: ago(200), reporter_name: "Sample Rider", owner_name: "Avery Demo" },
    { id: randomUUID(), reporter: ME, target_kind: "animal", target_id: U(103), target_owner: U(6), target_label: "Sample gelding", target_href: null,
      reason: "other", note: null, status: "no_action", created_at: ago(120), resolved_at: ago(100), reporter_name: "Sample Rider", owner_name: "Riley Sample-Barnes" },
  ];
  const report_log = [
    { acted_at: ago(200), action: "hide", note: "Three reports, messages confirmed by screenshots.", admin_name: "Sample Rider", target_kind: "member", target_label: "Avery Demo", reason: "harassment" },
    { acted_at: ago(100), action: "no_action", note: "Horse page is accurate; registry matches.", admin_name: "Sample Rider", target_kind: "animal", target_label: "Sample gelding", reason: "other" },
  ];
  const inviter_corrections = [
    { user_id: U(6), old_inviter: U(2), new_inviter: U(3), reason: "Signed up with the founder's spare link; the invite really came from #12.", corrected_by: ME, corrected_at: ago(150) },
  ];
  const tickets = [
    { id: "50000000-0000-4000-8000-000000000001", ticket_no: 103, due_at: ahead(1), account_id: ME, topic: "invite", subject: "Invite link says expired", page: "/join/sampleCodeG7h8", status: "open", created_at: ago(6), updated_at: ago(6) },
    { id: "50000000-0000-4000-8000-000000000002", ticket_no: 102, due_at: ago(2), account_id: ME, topic: "horses", subject: "Dam is wrong on my mare's pedigree", page: "/horses/5447175", status: "waiting", created_at: ago(50), updated_at: ago(20) },
    { id: "50000000-0000-4000-8000-000000000003", ticket_no: 101, due_at: ago(250), account_id: ME, topic: "plans", subject: "When do paid plans open?", page: null, status: "closed", created_at: ago(300), updated_at: ago(280) },
  ];
  const messages = [
    { id: randomUUID(), ticket_id: tickets[0].id, author: "member", body: "My friend sent me an invite last month and now it says the link expired. Can I still join?", created_at: ago(6) },
    { id: randomUUID(), ticket_id: tickets[1].id, author: "member", body: "SAMPLE BRISK ARROW shows the wrong dam. Her papers list a different mare. I can send a photo of the papers.", created_at: ago(50) },
    { id: randomUUID(), ticket_id: tickets[1].id, author: "support", body: "Thanks for the heads-up. Please reply with a photo of the registration papers and we will check the records.\n\nHorseGPT support", created_at: ago(20) },
    { id: randomUUID(), ticket_id: tickets[2].id, author: "member", body: "Is there a date for paid plans?", created_at: ago(300) },
    { id: randomUUID(), ticket_id: tickets[2].id, author: "support", body: "Not yet. Nothing will be charged before you choose a plan.\n\nHorseGPT support", created_at: ago(280) },
  ];
  const data_requests = [
    { id: randomUUID(), account_id: U(5), kind: "delete", note: null, hide_name_on_results: true, status: "open", due_at: ahead(27), created_at: ago(72), done_at: null },
    { id: randomUUID(), account_id: U(6), kind: "correct", note: "My city is wrong on my rider page. It should be Sample town, OK.", hide_name_on_results: null, status: "in_progress", due_at: ahead(4), created_at: ago(26 * 24), done_at: null },
    { id: randomUUID(), account_id: ME, kind: "export", note: null, hide_name_on_results: null, status: "done", due_at: ago(24 * 20), created_at: ago(24 * 50), done_at: ago(24 * 45) },
  ];
  const answer_test_questions = [
    [1, "Who is the sire of Sample High Blaze?", "pedigree", true], [2, "Who is the dam of Sample High Blaze?", "pedigree", true], [3, "Who is the sire of Sample Rusty Drifter?", "pedigree", true],
    [4, "How do NBHA divisions work?", "barrel_rules", true], [5, "What is the penalty for knocking over a barrel in NBHA?", "barrel_rules", true],
    [6, "How do I invite a friend to HorseGPT?", "app_help", false], [7, "How do I delete my data?", "app_help", false], [8, "What is a 5D barrel race?", "barrel_rules", true],
  ].map(([id, question, topic, expects_source]) => ({ id, question, topic, expects_source, active: id !== 8, created_at: ago(500) }));
  const RUN1 = "60000000-0000-4000-8000-000000000001";
  const answer_test_runs = [
    { id: RUN1, started_at: ago(30), finished_at: ago(29), model: "google/gemini-2.5-flash-lite", passed: 5, total: 7, notes: "Weekly run", started_by: ME },
    { id: randomUUID(), started_at: ago(24 * 7 + 30), finished_at: ago(24 * 7 + 29), model: "google/gemini-2.5-flash-lite", passed: 4, total: 7, notes: "Weekly run", started_by: ME },
    { id: randomUUID(), started_at: ago(24 * 14 + 30), finished_at: ago(24 * 14 + 29), model: "sample-deep-model", passed: 6, total: 7, notes: "Tried the deep model", started_by: ME },
  ];
  const answer_test_results = answer_test_questions.filter((q) => q.active).map((q) => {
    const passed = ![2, 5].includes(q.id);
    return { run_id: RUN1, question_id: q.id, passed, cited: q.id !== 5 && q.expects_source, ms: 1800 + q.id * 230, model: "google/gemini-2.5-flash-lite", sources: [],
      answer: passed ? `Sample answer for "${q.question}" with a cited source [1].` : "I couldn't find that in our records. Check the official registry for the final word." };
  });
  const knowledge_sources = [
    { id: randomUUID(), title: "Sample barrel racing association rulebook 2026", publisher: "Sample association", year: 2026, url: "https://example.test/rulebook-2026.pdf", kind: "rulebook", added_by: ME, created_at: ago(400), chunks: 412 },
    { id: randomUUID(), title: "Sample futurity results, fall 2025", publisher: "Sample producer", year: 2025, url: "https://example.test/results-fall-2025.pdf", kind: "results", added_by: ME, created_at: ago(200), chunks: 38 },
    { id: randomUUID(), title: "Sample youth division guide", publisher: null, year: null, url: "https://example.test/youth-guide", kind: "other", added_by: null, created_at: ago(900), chunks: 12 },
  ];
  const support_replies = [
    { id: randomUUID(), topic: "invite_link_broken", title: "Invite link does not work", sort: 20,
      body: "Hi,\n\nSorry about that. Each invite link works once and expires after 30 days. Please ask the member who invited you to make a new link for your email address.\n\nHorseGPT support" },
    { id: randomUUID(), topic: "pedigree_wrong", title: "Pedigree looks wrong", sort: 60,
      body: "Hi,\n\nThanks for the heads-up. Please reply with the horse's registered name, what looks wrong, and what you believe is right. A photo of the registration papers helps.\n\nHorseGPT support" },
    { id: randomUUID(), topic: "billing", title: "Billing question", sort: 100,
      body: "Hi,\n\nPaid plans are not open yet, so there is nothing to pay and nothing will be charged.\n\nHorseGPT support" },
  ];
  const blocks = [{ blocked: U(8), member_no: 1035, display_name: "Avery D.", created_at: ago(210) }];
  const usage = [];
  for (let d = 0; d < 30; d++) {
    const date = new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
    const n = 40 + ((d * 37) % 55);
    usage.push({ day: date, model: "google/gemini-2.5-flash-lite", calls: n, tokens_in: n * 2100, tokens_out: n * 380, cost_cents: Math.round(n * 0.031 * 100) / 100 });
    if (d % 3 === 0) usage.push({ day: date, model: "sample-deep-model", calls: 6, tokens_in: 6 * 4000, tokens_out: 6 * 900, cost_cents: 6 * 0.4 });
  }
  // Top members by AI cost are added up by the app from ai_usage rows.
  const top = [[ME, 412, 18.9], [U(4), 233, 9.1], [U(6), 120, 4.4]];
  return { accounts, emails, invite_links, reports, report_log, inviter_corrections, tickets, messages, data_requests,
    answer_test_questions, answer_test_runs, answer_test_results, knowledge_sources, support_replies, blocks, usage, top };
}
let db = seed();

function reply(res, code, body, extra = {}) {
  res.writeHead(code, { "Content-Type": "application/json", ...extra });
  res.end(body === undefined || body === null && code === 204 ? "" : JSON.stringify(body));
}

const nameOf = (id) => { const a = db.accounts.find((x) => x.user_id === id); return a ? `${a.first_name} ${a.last_name}` : "UNKNOWN"; };
const shortOf = (id) => { const a = db.accounts.find((x) => x.user_id === id); return a ? `${a.first_name} ${a.last_name[0]}.` : null; };
const noOf = (id) => db.accounts.find((x) => x.user_id === id)?.member_no ?? null;
const status = (i) => (i.revoked_at ? "revoked" : i.used_at ? "used" : i.expires_at < new Date().toISOString() ? "expired" : "ok");
const empty = () => mode === "empty";

function rpc(name, b) {
  switch (name) {
    case "admin_find_members": {
      const q = String(b.p_q ?? "").toLowerCase();
      return db.accounts.filter((a) => !q || `${a.first_name} ${a.last_name} ${db.emails[a.user_id]} ${a.member_no}`.toLowerCase().includes(q.replace(/^#/, "")))
        .sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, 50)
        .map((a) => ({ user_id: a.user_id, member_no: a.member_no, first_name: a.first_name, last_name: a.last_name, email: db.emails[a.user_id], status: a.status, plan_slug: "free", created_at: a.created_at }));
    }
    case "admin_set_member_status": { const a = db.accounts.find((x) => x.user_id === b.p_user); if (a) a.status = b.p_status; return 1; }
    case "invite_list": {
      const q = String(b.p_search ?? "").toLowerCase();
      return db.invite_links.filter((i) => !q || `${i.email} ${i.label ?? ""} ${i.code} ${nameOf(i.created_by)}`.toLowerCase().includes(q))
        .sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map(({ created_by, ...i }) => ({ ...i, inviter_id: created_by, inviter_name: created_by ? nameOf(created_by) : "Setup", status: status({ ...i }) }));
    }
    case "revoke_invite": { const i = db.invite_links.find((x) => x.id === b.p_id); if (i) i.revoked_at = new Date().toISOString(); return null; }
    case "invite_chain": {
      if (!b.p_user) return undefined; // the member's own chain: answered by mock-data-r2
      const out = []; let id = b.p_user; let d = 0;
      while (id && d < 20) { const a = db.accounts.find((x) => x.user_id === id); if (!a) break; out.push({ depth: d++, user_id: id, member_no: a.member_no, display_name: shortOf(id), joined_at: a.created_at }); id = a.invited_by; }
      return out;
    }
    case "admin_correct_inviter": { const a = db.accounts.find((x) => x.user_id === b.p_user); if (a) a.invited_by = b.p_new_inviter; return null; }
    case "admin_reports":
      return db.reports.filter((r) => r.status === (b.p_status ?? r.status)).sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map(({ reporter, target_owner, ...r }) => ({ ...r, target_hidden: r.status === "hidden", same_target_open: db.reports.filter((x) => x.target_id === r.target_id && x.status === "open").length }));
    case "admin_report_log": return db.report_log;
    case "admin_resolve_report": {
      const r = db.reports.find((x) => x.id === b.p_report);
      if (!r || r.status !== "open") return { __error: "HG_NOT_OPEN: this report is already closed" };
      const same = db.reports.filter((x) => x.target_id === r.target_id && x.status === "open");
      for (const x of same) { x.status = b.p_action === "hide" ? "hidden" : "no_action"; x.resolved_at = new Date().toISOString(); }
      db.report_log.unshift({ acted_at: new Date().toISOString(), action: b.p_action, note: b.p_note, admin_name: "Sample Rider", target_kind: r.target_kind, target_label: r.target_label, reason: r.reason });
      return same.length;
    }
    case "admin_audit_log":
      return [
        { at: ago(4), actor_name: "Sample Rider", action: "member_frozen", target_kind: "member", target_label: "Jordan Placeholder", reason: "Posted a young rider's school and full name after a warning.", before: "active", after: "frozen" },
        ...db.report_log.map((r) => ({ at: r.acted_at, actor_name: r.admin_name, action: r.action === "hide" ? "report_hide" : "report_no_action", target_kind: r.target_kind, target_label: r.target_label, reason: r.note, before: null, after: null })),
        { at: ago(150), actor_name: "Sample Rider", action: "inviter_corrected", target_kind: "member", target_label: "Riley Sample-Barnes", reason: db.inviter_corrections[0].reason, before: "Sample Founder", after: "Sample Inviter" },
        { at: ago(24 * 45), actor_name: "Sample Rider", action: "data_request", target_kind: "member", target_label: "Sample Rider", reason: "Export file emailed.", before: "open", after: "done" },
      ].filter((r) => !b.p_action || r.action.startsWith(b.p_action));
    case "admin_ai_usage": {
      const from = b.p_from ?? "0000-00-00"; const to = b.p_to ?? "9999-12-31";
      return db.usage.filter((u) => u.day >= from && u.day <= to).map((u) => ({ day: u.day, job: "chat", model: u.model, calls: u.calls, input_tokens: u.tokens_in,
        output_tokens: u.tokens_out, cost_usd: Math.round(u.cost_cents) / 100, failures: 0 }));
    }
    case "admin_1099_summary": return { people: 1, ready: 1, foreign: 0, waiting: 0, paid_cents: 210000, limit_cents: 200000 };
    case "admin_money_records": // one page, then none
      return b.p_after_at ? [] : [{ moved_at: ago(30), record_id: "sample-1", record: "Lesson sale", detail: "Sample lesson", member_no: 7, debit_cents: null, credit_cents: null,
        amount_cents: 2500, currency: "usd", status: "paid", reference: "pi_sample" }];
    case "admin_support_tickets":
      return db.tickets.filter((t) => !b.p_status || t.status === b.p_status).map((t) => ({ id: t.id, ticket_no: t.ticket_no, topic: t.topic, subject: t.subject, status: t.status, via: "web",
        member_name: nameOf(t.account_id), member_email: db.emails[t.account_id] ?? null, error_id: null, page_url: t.page, about_child: false, due_at: t.due_at,
        overdue: t.status === "open" && t.due_at < new Date().toISOString(), emailed_at: null, created_at: t.created_at, updated_at: t.updated_at,
        message_count: db.messages.filter((m) => m.ticket_id === t.id).length }));
    case "admin_support_reply": {
      const t = db.tickets.find((x) => x.id === b.p_ticket);
      if (!t) return { __error: "not found" };
      const id = randomUUID();
      db.messages.push({ id, ticket_id: t.id, author: "support", internal: Boolean(b.p_internal), body: b.p_body, created_at: new Date().toISOString() });
      t.status = b.p_status ?? (b.p_internal ? t.status : "waiting"); t.updated_at = new Date().toISOString();
      return id;
    }
    case "support_ticket_create": {
      const id = randomUUID(); const ticket_no = 100 + db.tickets.length;
      db.tickets.unshift({ id, ticket_no, account_id: ME, topic: b.p_topic, subject: String(b.p_subject ?? "").slice(0, 120), page: b.p_page_url ?? null, status: "open",
        due_at: ahead(2), created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      db.messages.push({ id: randomUUID(), ticket_id: id, author: "member", body: b.p_body, created_at: new Date().toISOString() });
      return [{ id, ticket_no, due_at: ahead(2) }];
    }
    case "support_ticket_reply": {
      const t = db.tickets.find((x) => x.id === b.p_ticket);
      if (!t) return { __error: "not found" };
      const id = randomUUID();
      db.messages.push({ id, ticket_id: t.id, author: "member", body: b.p_body, created_at: new Date().toISOString() });
      t.status = "open";
      return id;
    }
    case "support_ticket_close": { const t = db.tickets.find((x) => x.id === b.p_ticket); if (t) t.status = "closed"; return null; }
    // Members not in the R7 sample fall through to the other samples.
    case "member_lookup": return db.accounts.find((a) => a.member_no === Number(b.p_member_no))?.user_id;
    case "member_card": { const a = db.accounts.find((x) => x.user_id === b.p_user); return a ? [{ user_id: a.user_id, member_no: a.member_no, display_name: shortOf(a.user_id), roles: a.roles, city: a.city, residence_state: a.residence_state, photo_path: null }] : undefined; }
    case "blocked_by_me": return db.blocks.some((x) => x.blocked === b.p_owner);
    case "my_blocks": return db.blocks;
    case "data_request_create": {
      const id = randomUUID();
      db.data_requests.unshift({ id, account_id: ME, kind: b.p_kind, note: b.p_details ?? null, hide_name_on_results: b.p_hide_name ?? null, status: "open", due_at: ahead(30), created_at: new Date().toISOString(), done_at: null });
      return id;
    }
    case "admin_data_requests":
      return db.data_requests.filter((r) => !b.p_status || r.status === b.p_status).map((r) => ({ id: r.id, member_name: nameOf(r.account_id), email: db.emails[r.account_id] ?? null,
        kind: r.kind, details: r.note, hide_name_on_results: r.hide_name_on_results, status: r.status, due_at: r.due_at, overdue: r.status !== "done" && r.due_at < new Date().toISOString(),
        created_at: r.created_at, done_at: r.done_at, admin_note: r.admin_note ?? null }));
    case "admin_data_request_set": { const r = db.data_requests.find((x) => x.id === b.p_id); if (r) { r.status = b.p_status; r.admin_note = b.p_note ?? r.admin_note ?? null; } return null; }
    case "my_data_export": return { account: db.accounts.find((a) => a.user_id === ME) ?? null };
    default: return undefined;
  }
}

// The real tables' rows, made from the sample lists above.
function realRows() {
  const strip = (r, keys) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k)));
  const out = {
    accounts: db.accounts,
    admins: admin ? [{ user_id: ME, added_at: ago(900), note: "Sample admin", role: "owner" }] : [],
    invite_links: db.invite_links.map((i) => strip(i, ["email"])),
    reports: db.reports.map((r) => strip(r, ["target_label", "target_href", "reporter_name", "owner_name"])),
    inviter_corrections: db.inviter_corrections.map((c, n) => ({ id: `5c000000-0000-4000-8000-00000000000${n}`, ...c })),
    support_tickets: db.tickets.filter((t) => admin || t.account_id === ME).map((t) => ({ id: t.id, ticket_no: t.ticket_no, user_id: t.account_id, topic: t.topic, subject: t.subject,
      status: t.status, via: "web", page_url: t.page, due_at: t.due_at, created_at: t.created_at, updated_at: t.updated_at, closed_at: t.status === "closed" ? t.updated_at : null })),
    support_messages: db.messages.map((m) => ({ id: m.id, ticket_id: m.ticket_id, author_id: m.author === "support" ? ME : db.tickets.find((t) => t.id === m.ticket_id)?.account_id ?? ME,
      from_support: m.author === "support", internal: Boolean(m.internal), ai_drafted: false, body: m.body, created_at: m.created_at })).filter((m) => admin || !m.internal),
    data_requests: db.data_requests.filter((r) => r.account_id === ME || admin).map((r) => ({ id: r.id, user_id: r.account_id, kind: r.kind, details: r.note,
      hide_name_on_results: r.hide_name_on_results, status: r.status, due_at: r.due_at, created_at: r.created_at, done_at: r.done_at, admin_note: r.admin_note ?? null })),
    answer_test_questions: db.answer_test_questions,
    answer_test_runs: db.answer_test_runs,
    answer_test_results: db.answer_test_results,
    knowledge_sources: db.knowledge_sources.map((k) => strip(k, ["chunks"])),
    knowledge_chunks: db.knowledge_sources.flatMap((k) => Array.from({ length: k.chunks }, (_, n) => ({ id: `${k.id.slice(0, 24)}${String(n).padStart(12, "0")}`, source_id: k.id, seq: n, body: "Sample text." }))),
    support_replies: db.support_replies,
    ai_usage: [...db.usage.map((u, n) => ({ id: n + 1, job: "chat", provider: "sample", model: u.model, input_tokens: u.tokens_in, output_tokens: u.tokens_out,
      cost_usd: Math.round(u.cost_cents) / 100, outcome: "ok", created_at: `${u.day}T12:00:00Z` })),
    ...db.top.map(([user_id, calls, cents], n) => ({ id: 10_000 + n, user_id, job: "chat", provider: "sample", model: "google/gemini-2.5-flash-lite", input_tokens: calls * 2100,
      output_tokens: calls * 380, cost_usd: cents, outcome: "ok", created_at: ago(2) }))],
    feature_switches: [{ key: "ai_monthly_cap_usd", enabled: true, value: 50, note: "Sample monthly AI cap", updated_at: ago(100) }],
    blocks: db.blocks.map((x) => ({ blocker: ME, blocked: x.blocked, created_at: x.created_at })),
  };
  if (mode === "empty") for (const t of Object.keys(out)) if (!KEEP_WHEN_EMPTY.has(t)) out[t] = [];
  return out;
}
// Copies the sample lists into the shared store (on /__r7 changes and before each R7 request, so writes made
// through the functions show up in the tables).
let saved = null;
function load() {
  saved ??= Object.fromEntries(R7_TABLES.map((t) => [t, tableRows(t)]));
  const real = realRows();
  for (const t of R7_TABLES) setRows(t, t === "accounts" ? [...saved.accounts.filter((a) => !real.accounts.some((x) => x.user_id === a.user_id)), ...real.accounts] : real[t]);
}
function unload() { if (saved) for (const t of R7_TABLES) setRows(t, saved[t]); saved = null; }
// Writes made straight to the tables (answer test questions, knowledge sources) go back to the sample lists.
function keep(name) {
  if (name === "answer_test_questions") db.answer_test_questions = tableRows(name);
  if (name === "knowledge_sources") db.knowledge_sources = tableRows(name).map((k) => ({ chunks: 0, ...db.knowledge_sources.find((x) => x.id === k.id), ...k }));
}

// Returns true when it answered the request.
export function handleR7(req, res, url, body) {
  if (url.pathname === "/__r7") {
    if (url.searchParams.has("on")) on = url.searchParams.get("on") === "1";
    if (url.searchParams.has("admin")) admin = url.searchParams.get("admin") === "1";
    if (url.searchParams.has("mode")) mode = url.searchParams.get("mode");
    if (url.searchParams.get("reset") === "1") db = seed();
    if (on) load(); else unload();
    reply(res, 200, { on, admin, mode });
    return true;
  }
  if (!on) return false;
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.slice("/rest/v1/rpc/".length);
    if (!R7_RPCS.has(name)) return false;
    if (mode === "fail" && !["member_lookup", "member_card"].includes(name)) { reply(res, 500, { code: "XX000", message: "sample failure" }); return true; }
    if (mode === "empty" && name.startsWith("admin_") && !name.endsWith("_set") && !["admin_support_reply", "admin_correct_inviter", "admin_resolve_report", "admin_set_member_status"].includes(name)) { reply(res, 200, []); return true; }
    const out = rpc(name, body);
    if (out === undefined) return false;
    if (out && typeof out === "object" && "__error" in out) { reply(res, 400, { message: out.__error }); return true; }
    load();
    reply(res, out === null && SCHEMA.functions[name]?.[0]?.returns === "void" ? 204 : 200, out);
    return true;
  }
  if (!url.pathname.startsWith("/rest/v1/")) return false;
  const name = url.pathname.slice("/rest/v1/".length);
  if (!R7_TABLES.includes(name)) return false;
  if (mode === "fail" && !["accounts", "admins"].includes(name)) { reply(res, 500, { code: "XX000", message: "sample failure" }); return true; }
  const r = tableRequest(name, req.method, url, body, req.headers, ME);
  if (req.method !== "GET" && req.method !== "HEAD") keep(name);
  reply(res, r.status, r.body, { ...(r.headers ?? {}), "Access-Control-Expose-Headers": "Content-Range" });
  return true;
}
