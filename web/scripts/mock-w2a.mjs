// Dev/test stand-in for the barn team, assigned chores, reminders and calendar link (wave 2, group a). Never used in production.
// Sample people only ("Sample R." and friends). Hooked into scripts/mock-supabase.mjs.
//   GET /__w2a?mode=normal|empty|missing|fail   reset the sample data (normal: a barn, 3 people, chores, 2 reminders;
//                                              empty: no barns; missing: the functions answer "not there yet"; fail: they error)
//   GET /__w2a?as=owner|staff                  who the signed-in sample member is on the barn
import { randomUUID } from "node:crypto";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const at = (day, hm) => { hm = hm ?? "12:00"; const [h, m] = hm.split(":").map(Number); return new Date(Date.parse(`${day}T00:00:00Z`) + ((h + 6) * 60 + m) * 60000).toISOString(); };

const BARN = "22222222-2222-4222-8222-000000000001";
const HAND = "33333333-3333-4333-8333-000000000002";
const FARRIER = "33333333-3333-4333-8333-000000000003";
const NEWBIE = "33333333-3333-4333-8333-000000000004";
const CODE = "w2aInviteCode0001abcd";

export function w2a(userId) {
  let mode = "normal", as = "owner", on = false, s; // off until GET /__w2a, so group b's checklists and the shared calendar tables stay theirs
  const fresh = () => {
    s = { events: [], feeds: [], reminders: [], team: [], invites: new Map(), reminderRows: [], checklists: [] };
    if (mode === "empty") return;
    s.team = [
      { member_id: null, user_id: userId, display_name: "Sample R.", role: "owner", can_see_health: true, can_see_money: true, can_edit: true, all_horses: true, horse_ids: [], acts_for_owner: true, accepted_at: "2026-01-01T00:00:00Z" },
      { member_id: "44444444-4444-4444-8444-000000000002", user_id: HAND, display_name: "Sample H.", role: "staff", can_see_health: true, can_see_money: false, can_edit: true, all_horses: true, horse_ids: [], acts_for_owner: false, accepted_at: "2026-02-01T00:00:00Z" },
      { member_id: "44444444-4444-4444-8444-000000000003", user_id: FARRIER, display_name: "Sample F.", role: "farrier", can_see_health: true, can_see_money: false, can_edit: false, all_horses: false, horse_ids: [], acts_for_owner: false, accepted_at: "2026-03-01T00:00:00Z" },
    ];
    const ev = (title, day, hm, assignees, extra = {}) => s.events.push({ id: randomUUID(), barn_id: BARN, animal_id: null, area_code: "barn", kind: "chore", title, notes: null, starts_at: at(day, hm), all_day: !hm,
      repeat_freq: "none", repeat_interval: 1, repeat_count: null, repeat_until: null, source_table: null, source_id: null, status: "open", assignees, created_by: userId, ...extra });
    ev("Evening feed", TODAY, "17:00", [HAND]);
    ev("Check water", TODAY, "08:00", [userId]);
    ev("Drag the arena", addDays(TODAY, 1), null, [userId, HAND]);
    ev("Blanket check", addDays(TODAY, 2), "20:00", []);
    s.checklists = [{ id: "55555555-5555-4555-8555-000000000001", name: "Morning chores", time_of_day: "morning", items: [{ key: "water", label: "Water" }] }];
    s.reminderRows = [
      { id: randomUUID(), kind: "care_due", title: "Dash: Farrier: reset", event_id: null, occurs_at: at(TODAY, "14:00"), ref_id: null, due_at: at(TODAY, "08:00"), status: "due" },
      { id: randomUUID(), kind: "invoice_overdue", title: "Invoice 1012 is overdue", event_id: null, occurs_at: null, ref_id: null, due_at: at(addDays(TODAY, -1), "09:00"), status: "due" },
    ];
    s.feeds = [];
  };
  fresh();
  const gone = { code: "PGRST202", message: "Could not find the function horsegpt.x in the schema cache" };
  const barnRow = () => ({ barn_id: BARN, name: "Cedar Draw", slug: "cedar-draw-sample", my_role: as === "owner" ? "owner" : "staff", acts_for_owner: as === "owner",
    can_see_health: true, can_see_money: as === "owner", can_edit: as === "owner" });

  const mine = (rows) => (as === "owner" ? rows : rows.filter((e) => e.assignees.includes(userId)));

  /** Returns [status, body] when the call is ours, else undefined. */
  const route = function route(req, url, body) {
    const p = url.pathname;
    if (p === "/__w2a") {
      on = true;
      if (url.searchParams.get("mode")) mode = url.searchParams.get("mode");
      if (url.searchParams.get("as")) as = url.searchParams.get("as");
      fresh();
      return [200, { mode, as }];
    }
    if (!on) return undefined;
    const rpcName = p.startsWith("/rest/v1/rpc/") ? p.slice("/rest/v1/rpc/".length) : null;
    const OURS = ["my_barns", "barn_team", "care_invite_create", "care_invite_peek", "care_invite_accept", "barn_member_update", "barn_member_remove",
      "calendar_range", "calendar_complete", "calendar_set_reminders", "my_reminders", "reminder_dismiss", "calendar_feed_create", "calendar_feed_revoke"];
    const TABLES = ["calendar_events", "calendar_feeds", "event_reminders", "checklists"];
    const table = p.startsWith("/rest/v1/") && !rpcName ? p.slice("/rest/v1/".length) : null;
    if (!(rpcName && OURS.includes(rpcName)) && !(table && TABLES.includes(table))) return undefined;
    if (mode === "missing") return [404, gone];
    if (mode === "fail") return [500, { code: "XX000", message: "sample failure" }];
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");

    switch (rpcName) {
      case "my_barns": return [200, mode === "empty" ? [] : [barnRow()]];
      case "barn_team": return as === "owner" || true ? [200, s.team] : [200, []];
      case "care_invite_create": {
        s.invites.set(CODE, { role: body.p_role, email: body.p_email });
        return [200, [{ id: randomUUID(), code: CODE, expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }]];
      }
      case "care_invite_peek": {
        const i = s.invites.get(body.p_code);
        if (!i) return [200, [{ target: "none", target_name: null, role: null, inviter_name: null, status: "unknown" }]];
        return [200, [{ target: "barn", target_name: "Cedar Draw", role: i.role, inviter_name: "Sample R.", status: i.used ? "used" : "ok" }]];
      }
      case "care_invite_accept": {
        const i = s.invites.get(body.p_code);
        if (!i || i.used) return [400, { message: "HG_INVITE_INVALID: this invite link is used, expired or turned off" }];
        i.used = true;
        s.team.push({ member_id: randomUUID(), user_id: NEWBIE, display_name: "Sample N.", role: i.role, can_see_health: true, can_see_money: false, can_edit: false, all_horses: true, horse_ids: [], acts_for_owner: false, accepted_at: new Date().toISOString() });
        return [200, { barn_id: BARN, animal_id: null, role: i.role }];
      }
      case "barn_member_update": {
        const m = s.team.find((t) => t.member_id === body.p_member);
        if (!m) return [400, { message: "HG_NOT_ALLOWED: only the barn owner or a manager can change the team" }];
        if (body.p_role) m.role = body.p_role;
        for (const [k, c] of [["p_can_see_health", "can_see_health"], ["p_can_edit", "can_edit"], ["p_can_see_money", "can_see_money"]]) if (body[k] != null) m[c] = body[k];
        return [200, null];
      }
      case "barn_member_remove": s.team = s.team.filter((t) => t.member_id !== body.p_member); return [200, null];
      case "calendar_range": {
        const rows = mine(s.events).filter((e) => e.status !== "cancelled" && e.starts_at >= body.p_from && e.starts_at < body.p_to)
          .map((e) => ({ event_id: e.id, occurs_at: e.starts_at, ends_at: null, original_at: e.starts_at, occurrence_no: 1, title: e.title, kind: e.kind, area_code: e.area_code,
            area_name: "Barn, stalls and daily care", area_icon: "barn", area_color: "#6B5B3E", animal_id: e.animal_id, animal_name: null, barn_id: e.barn_id, status: e.status,
            all_day: e.all_day, repeat_freq: e.repeat_freq, assignees: e.assignees, record_kind: null, notes: e.notes }));
        return [200, rows];
      }
      case "calendar_complete": {
        const e = s.events.find((x) => x.id === body.p_event);
        if (!e) return [400, { message: "HG_NOT_FOUND: no such calendar item" }];
        e.status = body.p_action === "reopen" ? "open" : body.p_action === "skip" ? "skipped" : "done";
        return [200, { event_id: e.id }];
      }
      case "calendar_set_reminders": {
        s.reminders = s.reminders.filter((r) => !(r.event_id === body.p_event && r.channel === body.p_channel));
        for (const m of body.p_minutes ?? []) s.reminders.push({ id: randomUUID(), event_id: body.p_event, user_id: userId, minutes_before: m, channel: body.p_channel });
        // the sample "database job" turns a set reminder into a due one straight away, so the screen can show it
        const e = s.events.find((x) => x.id === body.p_event);
        if (e && body.p_channel === "app" && (body.p_minutes ?? []).length) s.reminderRows.push({ id: randomUUID(), kind: "care_due", title: e.title, event_id: e.id, occurs_at: e.starts_at, ref_id: null, due_at: new Date().toISOString(), status: "due" });
        return [200, (body.p_minutes ?? []).length];
      }
      case "my_reminders": return [200, s.reminderRows.filter((r) => r.status === "due")];
      case "reminder_dismiss": { const r = s.reminderRows.find((x) => x.id === body.p_id); if (r) r.status = "seen"; return [200, null]; }
      case "calendar_feed_create": {
        const token = `sampleFeedToken${s.feeds.length + 1}abcdefghijkl`;
        s.feeds.push({ id: randomUUID(), user_id: userId, label: body.p_label ?? null, barn_id: body.p_barn ?? null, created_at: new Date().toISOString(), last_used_at: null, revoked_at: null });
        return [200, token];
      }
      case "calendar_feed_revoke": { const f = s.feeds.find((x) => x.id === body.p_id); if (f) f.revoked_at = new Date().toISOString(); return [200, null]; }
      default: break;
    }

    // tables
    const q = url.searchParams;
    const eqv = (k) => { const v = q.get(k); return v && v.startsWith("eq.") ? v.slice(3) : null; };
    const out = (rows) => [200, single ? rows[0] ?? null : rows];
    if (table === "calendar_feeds") return out(s.feeds.filter((f) => !f.revoked_at));
    if (table === "event_reminders") return out(s.reminders.filter((r) => !eqv("event_id") || r.event_id === eqv("event_id")));
    if (table === "checklists") return out(s.checklists);
    if (table === "calendar_events") {
      if (req.method === "POST") {
        const b = Array.isArray(body) ? body[0] : body;
        const row = { id: randomUUID(), status: "open", created_by: userId, repeat_count: null, repeat_until: null, source_table: null, source_id: null, ...b };
        if (as !== "owner") return [403, { code: "42501", message: "new row violates row-level security policy for table \"calendar_events\"" }];
        s.events.push(row);
        return [201, single ? row : [row]];
      }
      const idIn = q.get("id");
      const ids = idIn?.startsWith("in.") ? idIn.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")) : idIn?.startsWith("eq.") ? [idIn.slice(3)] : null;
      const rows = ids ? s.events.filter((e) => ids.includes(e.id)) : s.events;
      if (req.method === "PATCH") { rows.forEach((e) => Object.assign(e, body)); return out(rows.map((e) => ({ id: e.id }))); }
      return out(rows);
    }
    return [200, []];
  };
  route.off = () => { on = false; };
  return route;
}
export { BARN, CODE };
