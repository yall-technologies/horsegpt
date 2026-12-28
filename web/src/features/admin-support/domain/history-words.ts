// The history in plain words: what was done, on what, and what a value was and became. Never codes or raw data.
const ACTION: Record<string, string> = {
  "rule.asked": "Asked for a rule change", "rule.planned": "Planned a rule change", "rule.done": "Approved a rule change",
  "rule.declined": "Turned down a rule change", "rule.cancelled": "Called off a rule change",
  "rule.ai": "Changed an AI rule", "rule.commerce": "Changed a payout or webhook rule", "rule.feature": "Changed a feature rule",
  "rule.show": "Changed a show office rule", "rule.rate": "Changed a limit on tries", "rule.health": "Changed an alert rule",
  "rule.rulebook": "Changed a rulebook setting", "rule.refresh": "Changed how fresh web facts must be",
  "rule.visibility": "Changed who sees new records", "rule.prompt": "Changed the AI instructions",
  "setting.update": "Changed a setting", "switch.on": "Turned a switch on", "switch.off": "Turned a switch off",
  "switch.audience": "Changed who gets a feature", "switch.confirm_requested": "Asked to confirm a switch",
  "ticket.sort": "Sorted a help ticket", ticket_status: "Changed a help ticket", "support.sort_rule": "Changed a ticket sorting rule",
  "support.reply": "Changed a saved reply", "help.save": "Saved a help article",
  "suggestion.heard": "Marked a suggestion as heard", "suggestion.planned": "Marked a suggestion as planned",
  "suggestion.building": "Marked a suggestion as being built", "suggestion.shipped": "Marked a suggestion as done",
  "suggestion.not_now": "Answered a suggestion: not now", "suggestion.joined": "Joined two suggestions",
  "staff.save": "Added or changed a staff person", "staff.remove": "Removed a staff person",
  "admin.insert": "Added a staff person", "admin.update": "Changed a staff person", "admin.delete": "Removed a staff person",
  "member.note": "Wrote a note on a member", "member.note_removed": "Removed a note on a member",
  "member.freeze": "Put an account on hold", "member.ban": "Banned an account", "member.unfreeze": "Restored an account",
  "impersonation.start": "Opened a member's view", "impersonation.look": "Looked at a member's view", "impersonation.end": "Closed a member's view",
  "report.hide": "Hid a reported item", "report.no_action": "Left a reported item up",
  "second_look.restore": "Put a hidden item back", "second_look.keep": "Kept an item hidden after a second look",
  "legal.in_review": "Started on a legal letter", "legal.done": "Finished a legal letter", "legal.refused": "Refused a legal letter",
  "legal.spam": "Marked a legal letter as junk",
  "words.stop": "Set words to be stopped", "words.flag": "Set words to be flagged", "words.remove": "Removed words from the list",
  "source.set": "Changed a data source", "history.export": "Saved the history as a file", "alert.ack": "Marked an alert as seen",
  "inviter.correct": "Corrected an inviter", "refund.request": "Asked for a refund",
  "plan.update": "Changed a plan", "plan.feature": "Changed what a plan includes", "plan.limits": "Changed plan limits",
  "ai_account.save": "Saved an AI account", "ai_account.key": "Changed an AI account key", "ai_model.save": "Saved an AI model",
  "ai_preset.save": "Saved an AI set-up", "ai_preset.model": "Changed which model an AI set-up uses",
  "ai.specialist": "Changed an AI helper", "ai.tool": "Changed an AI tool", "ai.question_blocked": "AI: blocked a takeover try",
  "ai.question_cleaned": "AI: took a private number out of a question", "ai.answer_cleaned": "AI: took a private number out of an answer",
  "ai.emergency": "AI: said call your vet first", "ai.advice_question": "AI: asked about a dose, law or money",
  "ai.tool_stopped": "AI: stopped from changing records", "ai_chat.open": "Opened a member's AI chat",
  "phone_country.update": "Changed a phone country", "brand.publish": "Published the brand look", "edit.save": "Saved an edit",
  "visibility.default": "Changed who sees new records", "feature.status": "Changed a feature's status",
  "field.define": "Added or changed a field", "field.value": "Changed a field", "graph.merge": "Joined two records",
  "graph.unmerge": "Split a joined record", "graph.pathway": "Changed a record link", "graph.revoke_share": "Ended a share",
  "graph.dlq_replay": "Tried a failed update again", "horse.share_end": "Ended a horse share",
  "rulebook.change": "Changed a rulebook", "rulebook.link": "Linked a rulebook", "rulebook.org": "Changed a rulebook group",
  "rulebook.setting": "Changed a rulebook setting", "market.order_decide": "Decided a market order",
  "market.order_problem": "Flagged a market order problem", "market.order_release": "Released a market order",
  "wallet.ledger_reverse": "Reversed a wallet entry", "lane4.ledger_reverse": "Reversed a money entry",
  "partner_key.on": "Turned a partner key on", "partner_key.off": "Turned a partner key off",
  "studio.control": "Used a site control", "studio.webhook_retry": "Sent a payment notice again",
  "builder.claim": "Claimed a building task", "playbook.load": "Loaded a playbook", "starter.ask_save": "Saved an ask",
  "starter.ask_triage": "Sorted an ask", "ask.link_proof": "Linked proof to an ask",
  event_claim_decide: "Decided who runs an event", producer_decide: "Answered a request to run events",
  empty_search_close: "Closed an empty search", ad_photo_approve: "Approved an ad photo", ad_photo_reject: "Turned down an ad photo",
};

/** Prefixes the database can filter on. */
export const ACTION_KINDS: readonly (readonly [string, string])[] = [
  ["rule.", "Rules"], ["setting.", "Settings"], ["switch.", "Switches"], ["report.", "Reports"], ["member.", "Member accounts"],
  ["impersonation.", "Looks at a member's view"], ["staff.", "Staff"], ["support.", "Saved replies and sorting"], ["ticket", "Help tickets"],
  ["suggestion.", "Suggestions"], ["help.", "Help articles"], ["legal.", "Legal letters"], ["words.", "Word list"],
  ["source.", "Data sources"], ["plan.", "Plans"], ["ai.", "AI safety"], ["history.", "History files"],
];

const sentence = (s: string) => {
  const t = s.replace(/[._]+/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : "";
};
export const actionWords = (action: string) => ACTION[action] ?? sentence(action);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): boolean => typeof v === "string" && UUID.test(v);

const THING: Record<string, string> = {
  rule_plan: "Rule", setting: "Setting", switch: "Switch", switch_audience: "Switch", ticket: "Help ticket", support_rule: "Sorting rule",
  support_reply: "Saved reply", suggestion: "Suggestion", help_article: "Help article", member: "Member", report: "Report",
  legal_request: "Legal letter", hidden_item: "Hidden item", word_list: "Words", puller: "Automatic puller", source: "Named source", alert: "Alert", audit_log: "History",
};
const NAMED_BY_KEY = new Set(["rule_plan", "setting", "switch", "switch_audience", "help_article"]);

/** What it was done to. `names` turns record numbers into people or things; a number nobody can name is left out. */
export function targetWords(kind: string | null, id: string | null, names: ReadonlyMap<string, string>): string | null {
  if (!kind) return null;
  const thing = THING[kind] ?? (kind.startsWith("rule_") ? "Rule" : sentence(kind));
  if (!id) return thing;
  const named = names.get(id);
  if (named) return `${thing}: ${named}`;
  if (isId(id)) return thing;
  if (NAMED_BY_KEY.has(kind) || kind.startsWith("rule_")) return `${thing}: ${sentence(id.slice(id.indexOf("/") + 1).replace(/-/g, " "))}`;
  return `${thing}: ${id}`;
}

const FIELD: Record<string, string> = {
  running: "Running", minutes_between: "Minutes between pulls", a_minute: "Requests a minute", shown: "Shown to members", ai_reads: "Read by the AI",
  assigned_to: "Given to", refund_limit_cents: "Refund limit", run_at: "Takes effect", app: "App", same_as: "Joined with", does: "What happens",
  from: "From", to: "To",
};
// A data source is stored under other names than the change that was asked for.
const SOURCE_ROW: Record<string, string> = {
  enabled: "running", cadence_minutes: "minutes_between", rate_per_minute: "a_minute", released: "shown", ai_allowed: "ai_reads",
};
const SKIP = new Set(["id", "created_at", "updated_at", "session"]);
const CODE = /^[a-z]+(_[a-z]+)+$/;
const STAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
const LONGEST = 300;

function valueWords(key: string, v: unknown, names: ReadonlyMap<string, string>): string | null {
  if (v === null || v === undefined || v === "") return "nothing";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return key.endsWith("_cents") ? (v / 100).toLocaleString("en-US", { style: "currency", currency: "USD" }) : String(v);
  if (Array.isArray(v)) return v.map((x) => valueWords(key, x, names)).filter(Boolean).join(", ") || "nothing";
  if (typeof v === "object") return Object.entries(v).flatMap(([k, x]) => {
    const said = SKIP.has(k) ? null : valueWords(k, x, names);
    return said === null ? [] : [`${fieldWords(k).toLowerCase()} ${said}`];
  }).join(", ") || null;
  const s = String(v);
  if (isId(s)) return names.get(s) ?? null;
  if (STAMP.test(s) && !Number.isNaN(Date.parse(s))) {
    return new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
  }
  const t = CODE.test(s) ? s.replace(/_/g, " ") : s;
  return t.length > LONGEST ? `${t.slice(0, LONGEST)}...` : t;
}
const fieldWords = (k: string) => FIELD[k] ?? sentence(k.replace(/_(cents|id)$/, ""));

function asRow(v: unknown, action: string): Record<string, unknown> | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "object" || Array.isArray(v)) return { value: v };
  const row = v as Record<string, unknown>;
  if (action !== "source.set") return row;
  const out = Object.fromEntries(Object.entries(row).map(([k, x]) => [SOURCE_ROW[k] ?? k, x]));
  if (typeof row.killed === "boolean") out.running = !row.killed;
  return out;
}

/** What changed, one readable line a field. Fields that stayed the same are left out. */
export function changeLines(was: unknown, became: unknown, action: string, names: ReadonlyMap<string, string>): string[] {
  const a = asRow(was, action);
  const b = asRow(became, action);
  return Object.keys(b ?? a ?? {}).flatMap((key) => {
    if (SKIP.has(key)) return [];
    const old = a && key in a ? valueWords(key, a[key], names) : null;
    const now = b ? valueWords(key, b[key], names) : null;
    const name = fieldWords(key);
    if (a && b && key in a) return JSON.stringify(a[key]) === JSON.stringify(b[key]) || (old === null && now === null) ? [] : [`${name}: was ${old ?? "another record"}, now ${now ?? "another record"}`];
    if (b) return now === null || now === "nothing" ? [] : [`${name}: ${now}`];
    return old === null || old === "nothing" ? [] : [`${name}: was ${old}`];
  });
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (s: string | null | undefined): s is string => !!s && DAY.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const EARLY_UTC_HOUR = 6; // about midnight in the staff's Central time, before any clock change that day
/** When a calendar day starts for staff (Central time), so "from" and "to" mean the days they picked. */
export function dayStart(ymd: string): string {
  const probe = new Date(Date.parse(ymd) + EARLY_UTC_HOUR * HOUR_MS);
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", timeZoneName: "longOffset" })
    .formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "";
  return new Date(`${ymd}T00:00:00${zone.replace("GMT", "") || "Z"}`).toISOString();
}
export const dayAfter = (ymd: string) => new Date(Date.parse(ymd) + DAY_MS).toISOString().slice(0, "YYYY-MM-DD".length);

export type ExportRow = {
  at: string; actor_name: string; action: string; target_kind: string | null; target_id: string | null; was: unknown; became: unknown; reason: string | null;
};
export const EXPORT_HEAD = ["When", "Who", "What", "On", "Reason", "Changes"];
export function exportCells(r: ExportRow, names: ReadonlyMap<string, string>): string[] {
  return [r.at, r.actor_name, actionWords(r.action), targetWords(r.target_kind, r.target_id, names) ?? "", r.reason ?? "",
    changeLines(r.was, r.became, r.action, names).join("; ")];
}
