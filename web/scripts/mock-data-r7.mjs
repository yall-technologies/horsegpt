// Dev-only sample data for the wave R7 screens (admin, support and safety), used by mock-supabase.mjs.
// Off until GET /__r7?on=1, so other screen sets see the mock exactly as before.
//   /__r7?on=1&admin=1&mode=normal|empty|fail
//     admin=0: the sample member is not an admin (admin pages answer "page not found")
//     mode=empty: today's real state: existing tables are empty, tables and functions not built yet answer
//                 like PostgREST does for missing ones; mode=fail: every R7 read fails with a server error.
// Sample data only: placeholder names on example.test addresses, no real people.
import { randomUUID } from "node:crypto";

const ME = "00000000-0000-4000-8000-000000000001";
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const ahead = (d) => new Date(Date.now() + d * 86_400_000).toISOString();

let on = false;
let admin = true;
let mode = "normal";

const NEW_TABLES = new Set(["support_tickets", "support_messages", "data_requests"]);
const NEW_RPCS = new Set(["admin_members", "admin_set_member_status", "admin_audit_log", "admin_ai_usage", "admin_ai_top_users",
  "admin_support_tickets", "admin_set_ticket_status", "admin_data_requests", "admin_set_data_request_status",
  "support_ticket_create", "support_ticket_reply", "my_reports", "data_request_create"]);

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
    { id: "50000000-0000-4000-8000-000000000001", account_id: ME, topic: "invite", subject: "Invite link says expired", page: "/join/sampleCodeG7h8", status: "open", created_at: ago(6), updated_at: ago(6) },
    { id: "50000000-0000-4000-8000-000000000002", account_id: ME, topic: "horses", subject: "Dam is wrong on my mare's pedigree", page: "/horses/5447175", status: "waiting", created_at: ago(50), updated_at: ago(20) },
    { id: "50000000-0000-4000-8000-000000000003", account_id: ME, topic: "plans", subject: "When do paid plans open?", page: null, status: "closed", created_at: ago(300), updated_at: ago(280) },
  ];
  const messages = [
    { id: randomUUID(), ticket_id: tickets[0].id, author: "member", body: "My friend sent me an invite last month and now it says the link expired. Can I still join?", created_at: ago(6) },
    { id: randomUUID(), ticket_id: tickets[1].id, author: "member", body: "ACRES OF DOCSANNA shows the wrong dam. Her papers list a different mare. I can send a photo of the papers.", created_at: ago(50) },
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
    [1, "Who is the sire of Dash For Cash?", "pedigree", true], [2, "Who is the dam of Dash For Cash?", "pedigree", true], [3, "Who is the sire of Frenchmans Guy?", "pedigree", true],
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
  const top = [
    { member_no: 1024, display_name: "Sample R.", calls: 412, cost_cents: 18.9 },
    { member_no: 1031, display_name: "Casey E.", calls: 233, cost_cents: 9.1 },
    { member_no: 1033, display_name: "Riley S.", calls: 120, cost_cents: 4.4 },
  ];
  return { accounts, emails, invite_links, reports, report_log, inviter_corrections, tickets, messages, data_requests,
    answer_test_questions, answer_test_runs, answer_test_results, knowledge_sources, support_replies, blocks, usage, top };
}
let db = seed();

// ---- tiny PostgREST filter
const unq = (v) => v.replace(/^"|"$/g, "");
function test(row, key, expr) {
  const val = row[key];
  const [op, ...rest] = expr.split(".");
  const arg = rest.join(".");
  switch (op) {
    case "eq": return String(val) === unq(arg);
    case "neq": return String(val) !== unq(arg);
    case "gt": return String(val ?? "") > arg;
    case "gte": return String(val ?? "") >= arg;
    case "lt": return String(val ?? "") < arg;
    case "is": return arg === "null" ? val == null : String(val) === arg;
    case "ilike": return String(val ?? "").toLowerCase().includes(arg.replace(/\*/g, "").toLowerCase());
    case "not": { const [o2, ...r2] = arg.split("."); return !test(row, key, `${o2}.${r2.join(".")}`); }
    case "in": return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(val));
    default: return true;
  }
}
function query(rows, url) {
  let out = rows;
  for (const [k, v] of url.searchParams) {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k)) continue;
    if (k === "or") {
      const parts = v.replace(/^\(|\)$/g, "").split(",");
      out = out.filter((r) => parts.some((p) => { const [col, ...e] = p.split("."); return test(r, col, e.join(".")); }));
      continue;
    }
    out = out.filter((r) => test(r, k, v));
  }
  const order = url.searchParams.get("order");
  if (order) {
    const [col, dir] = order.split(",")[0].split(".");
    out = [...out].sort((a, b) => String(a[col] ?? "").localeCompare(String(b[col] ?? ""), undefined, { numeric: true }) * (dir === "desc" ? -1 : 1));
  }
  const limit = Number(url.searchParams.get("limit") ?? 0);
  return limit ? out.slice(0, limit) : out;
}

function reply(res, code, body, extra = {}) {
  res.writeHead(code, { "Content-Type": "application/json", ...extra });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
const missingRpc = (res, name) => reply(res, 404, { code: "PGRST202", message: `Could not find the function horsegpt.${name}` });
const missingTable = (res, name) => reply(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${name}' in the schema cache` });

const nameOf = (id) => { const a = db.accounts.find((x) => x.user_id === id); return a ? `${a.first_name} ${a.last_name}` : "UNKNOWN"; };
const shortOf = (id) => { const a = db.accounts.find((x) => x.user_id === id); return a ? `${a.first_name} ${a.last_name[0]}.` : null; };
const noOf = (id) => db.accounts.find((x) => x.user_id === id)?.member_no ?? null;
const status = (i) => (i.revoked_at ? "revoked" : i.used_at ? "used" : i.expires_at < new Date().toISOString() ? "expired" : "ok");
const empty = () => mode === "empty";

function rpc(name, b) {
  switch (name) {
    case "admin_members": {
      const q = String(b.p_search ?? "").toLowerCase();
      return db.accounts.filter((a) => (!b.p_status || a.status === b.p_status) &&
        (!q || `${a.first_name} ${a.last_name} ${db.emails[a.user_id]} ${a.member_no}`.toLowerCase().includes(q.replace(/^#/, ""))))
        .sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map((a) => ({ ...a, email: db.emails[a.user_id], invited_by_name: a.invited_by ? nameOf(a.invited_by) : null,
          invites_made: db.invite_links.filter((i) => i.created_by === a.user_id).length, reports_against: db.reports.filter((r) => r.target_owner === a.user_id).length }));
    }
    case "admin_set_member_status": { const a = db.accounts.find((x) => x.user_id === b.p_user); if (a) a.status = b.p_status; return null; }
    case "invite_list": {
      const q = String(b.p_search ?? "").toLowerCase();
      return db.invite_links.filter((i) => !q || `${i.email} ${i.label ?? ""} ${i.code} ${nameOf(i.created_by)}`.toLowerCase().includes(q))
        .sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map((i) => ({ ...i, inviter_id: i.created_by, inviter_name: i.created_by ? nameOf(i.created_by) : "Setup", status: status(i) }));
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
        .map((r) => ({ ...r, target_hidden: r.status === "hidden", same_target_open: db.reports.filter((x) => x.target_id === r.target_id && x.status === "open").length }));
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
    case "admin_ai_usage": { const since = new Date(Date.now() - b.p_days * 86_400_000).toISOString().slice(0, 10); return db.usage.filter((u) => u.day > since); }
    case "admin_ai_top_users": return db.top;
    case "admin_support_tickets":
      return db.tickets.filter((t) => !b.p_status || t.status === b.p_status).map((t) => ({ ...t, member_no: noOf(t.account_id), display_name: shortOf(t.account_id), messages: db.messages.filter((m) => m.ticket_id === t.id).length }));
    case "admin_set_ticket_status": { const t = db.tickets.find((x) => x.id === b.p_ticket); if (t) { t.status = b.p_status; t.updated_at = new Date().toISOString(); } return null; }
    case "support_ticket_create": {
      const id = randomUUID();
      db.tickets.unshift({ id, account_id: ME, topic: b.p_topic, subject: b.p_message.slice(0, 60), page: b.p_page, status: "open", created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      db.messages.push({ id: randomUUID(), ticket_id: id, author: "member", body: b.p_message, created_at: new Date().toISOString() });
      return id;
    }
    case "support_ticket_reply": {
      const t = db.tickets.find((x) => x.id === b.p_ticket);
      if (!t) return { __error: "not found" };
      db.messages.push({ id: randomUUID(), ticket_id: t.id, author: admin ? "support" : "member", body: b.p_body, created_at: new Date().toISOString() });
      t.status = admin ? "waiting" : "open";
      return null;
    }
    case "member_lookup": return db.accounts.find((a) => a.member_no === Number(b.p_member_no))?.user_id ?? null;
    case "member_card": { const a = db.accounts.find((x) => x.user_id === b.p_user); return a ? [{ user_id: a.user_id, member_no: a.member_no, display_name: shortOf(a.user_id), roles: a.roles, city: a.city, residence_state: a.residence_state, photo_path: null }] : []; }
    case "blocked_by_me": return db.blocks.some((x) => x.blocked === b.p_owner);
    case "my_reports": return db.reports.filter((r) => r.reporter === ME).map((r) => ({ ...r }));
    case "my_blocks": return db.blocks;
    case "data_request_create": {
      const id = randomUUID();
      db.data_requests.unshift({ id, account_id: ME, kind: b.p_kind, note: b.p_note, hide_name_on_results: b.p_hide_name, status: "open", due_at: ahead(30), created_at: new Date().toISOString(), done_at: null });
      return id;
    }
    case "admin_data_requests":
      return db.data_requests.filter((r) => !b.p_status || r.status === b.p_status).map((r) => ({ ...r, member_no: noOf(r.account_id), display_name: shortOf(r.account_id) }));
    case "admin_set_data_request_status": { const r = db.data_requests.find((x) => x.id === b.p_id); if (r) r.status = b.p_status; return null; }
    default: return undefined;
  }
}

function tableRows(name) {
  switch (name) {
    case "accounts": return db.accounts;
    case "admins": return admin ? [{ user_id: ME, added_at: ago(900), note: "Sample admin" }] : [];
    case "invite_links": return db.invite_links;
    case "reports": return db.reports;
    case "inviter_corrections": return db.inviter_corrections;
    case "support_tickets": return db.tickets.filter((t) => admin || t.account_id === ME);
    case "support_messages": return db.messages;
    case "data_requests": return db.data_requests.filter((r) => r.account_id === ME || admin);
    case "answer_test_questions": return db.answer_test_questions;
    case "answer_test_runs": return db.answer_test_runs;
    case "answer_test_results":
      return db.answer_test_results.map((r) => ({ ...r, answer_test_questions: db.answer_test_questions.find((q) => q.id === r.question_id) ?? null }));
    case "knowledge_sources": return db.knowledge_sources.map((s) => ({ ...s, knowledge_chunks: [{ count: s.chunks }] }));
    case "support_replies": return db.support_replies;
    default: return null;
  }
}
const EXISTING_EMPTY_KEEP = new Set(["accounts", "admins", "support_replies", "answer_test_questions"]);

// Returns true when it answered the request.
export function handleR7(req, res, url, body) {
  if (url.pathname === "/__r7") {
    if (url.searchParams.has("on")) on = url.searchParams.get("on") === "1";
    if (url.searchParams.has("admin")) admin = url.searchParams.get("admin") === "1";
    if (url.searchParams.has("mode")) mode = url.searchParams.get("mode");
    if (url.searchParams.get("reset") === "1") db = seed();
    reply(res, 200, { on, admin, mode });
    return true;
  }
  if (!on) return false;
  const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.slice("/rest/v1/rpc/".length);
    if (name === "chat_list" || name === "chat_messages") return false;
    if (mode === "fail" && (NEW_RPCS.has(name) || ["admin_reports", "admin_report_log", "invite_list"].includes(name))) { reply(res, 500, { code: "XX000", message: "sample failure" }); return true; }
    if (empty() && NEW_RPCS.has(name)) { missingRpc(res, name); return true; }
    if (empty() && ["admin_reports", "admin_report_log", "invite_list", "my_blocks"].includes(name)) { reply(res, 200, []); return true; }
    const out = rpc(name, body);
    if (out === undefined) return false;
    if (out && typeof out === "object" && "__error" in out) { reply(res, 400, { message: out.__error }); return true; }
    reply(res, 200, out);
    return true;
  }
  if (!url.pathname.startsWith("/rest/v1/")) return false;
  const name = url.pathname.slice("/rest/v1/".length);
  let rows = tableRows(name);
  if (rows === null) return false;
  if (name === "accounts" && single) { // the signed-in member (getMe and the account page)
    const hit = query(rows, url);
    reply(res, 200, hit[0] ?? null);
    return true;
  }
  if (mode === "fail" && !["accounts", "admins"].includes(name)) { reply(res, 500, { code: "XX000", message: "sample failure" }); return true; }
  if (empty() && NEW_TABLES.has(name)) { missingTable(res, name); return true; }
  if (empty() && !EXISTING_EMPTY_KEEP.has(name)) rows = name === "accounts" ? rows : [];
  if (req.method === "DELETE") {
    const hit = new Set(query(rows, url));
    if (name === "knowledge_sources") db.knowledge_sources = db.knowledge_sources.filter((s) => !hit.has(s) && ![...hit].some((h) => h.id === s.id));
    reply(res, 204);
    return true;
  }
  if (req.method === "POST") {
    if (name === "answer_test_questions") {
      const row = { id: db.answer_test_questions.length + 1, active: true, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      db.answer_test_questions.push(row);
      reply(res, 201, single ? row : [row]);
      return true;
    }
    return false;
  }
  if (req.method === "PATCH") {
    const hit = query(rows, url);
    if (name === "answer_test_questions") for (const h of hit) Object.assign(db.answer_test_questions.find((q) => q.id === h.id), body);
    reply(res, 200, single ? hit[0] ?? null : hit);
    return true;
  }
  const all = query(rows, { searchParams: new URLSearchParams([...url.searchParams].filter(([k]) => k !== "limit")) });
  const out = query(rows, url);
  const range = { "Content-Range": `${out.length ? `0-${out.length - 1}` : "*"}/${all.length}`, "Access-Control-Expose-Headers": "Content-Range" };
  if (req.method === "HEAD") { res.writeHead(200, { "Content-Type": "application/json", ...range }); res.end(); return true; }
  reply(res, 200, single ? out[0] ?? null : out, range);
  return true;
}
