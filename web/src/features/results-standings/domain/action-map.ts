// Every StatBook write a member or admin can make from a form, as data: which database function it calls and how
// each form field becomes an argument. Rules (who may, limits, switches) live in the database functions; this map
// only reads fields with their format caps. One server action (actions/statbook-action.ts) runs any entry.
import { FIELD } from "../config/limits.ts";
import { parseSplits } from "./splits.ts";
import { checkExtra } from "./check-settings.ts";

type Read = (f: FormData) => unknown;
// fn: a database function; table: a plain insert into a table the member owns (row rules check it).
export type ActionSpec = { fn?: string; table?: string; args: Record<string, Read>; done: string };

const s = (k: string, max: number = FIELD.name): Read => (f) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const id = (k: string): Read => (f) => { const v = String(f.get(k) ?? ""); return /^[0-9a-f-]{36}$/i.test(v) ? v : null; };
const bool = (k: string): Read => (f) => f.get(k) === "on" || f.get(k) === "true";
const int = (k: string): Read => (f) => { const v = Number(f.get(k)); return Number.isInteger(v) ? v : null; };
const list = (k: string): Read => (f) => f.getAll(k).map((x) => String(x).trim().slice(0, FIELD.name)).filter(Boolean);
const lines = (k: string): Read => (f) => String(f.get(k) ?? "").split("\n").map((x) => x.trim().slice(0, FIELD.name)).filter(Boolean);
const fixed = (v: unknown): Read => () => v;
const client = (): Read => () => crypto.randomUUID();
const reason = s("reason", FIELD.note);
const cents = (k: string): Read => (f) => { const v = Number(String(f.get(k) ?? "").replace(/[$,\s]/g, "")); return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null; };
const pos = (k: string): Read => (f) => { const v = Number(String(f.get(k) ?? "").replace(/\D/g, "")); return Number.isInteger(v) && v >= 1 ? v : null; };
const splitsOf = (k: string): Read => (f) => parseSplits(String(f.get(k) ?? "").slice(0, FIELD.note));
const board = (): Read => (f) => ({ id: s("id", FIELD.board)(f), association: s("association")(f), kind: s("kind")(f), title: s("title")(f),
  board_group: s("group")(f), season_rule: s("season_rule", FIELD.note)(f), qualify_count: num("qualify_count")(f), cut_label: s("cut_label")(f),
  official_url: s("official_url", FIELD.link)(f), sort: int("sort")(f), enabled: bool("enabled")(f) });
const num = (k: string): Read => (f) => { const v = String(f.get(k) ?? "").trim(); return v === "" || !Number.isFinite(Number(v)) ? null : Number(v); };

export const ACTIONS: Record<string, ActionSpec> = {
  run_add: { table: "app_runs", args: { horse_name: s("horse"), event_name: s("event", FIELD.place), run_on: s("date", FIELD.date), time_text: s("time", FIELD.time),
    place: pos("place"), division: s("division", FIELD.division), money_cents: cents("money"), audience: s("audience"), source: fixed("typed") }, done: "Run saved. It shows as Added by rider until others confirm it." },
  media_link: { table: "run_media", args: { run_kind: s("run_kind", FIELD.division), run_ref: s("run_ref", FIELD.place), kind: fixed("replay_link"), url: s("url", FIELD.link), audience: s("audience") }, done: "Replay linked." },
  media_video: { table: "run_media", args: { run_kind: s("run_kind", FIELD.division), run_ref: s("run_ref", FIELD.place), kind: fixed("video"), upload_id: id("upload"), audience: s("audience") }, done: "Video added to this run." },
  media_splits: { table: "run_media", args: { run_kind: s("run_kind", FIELD.division), run_ref: s("run_ref", FIELD.place), kind: fixed("splits"), splits: splitsOf("splits"), audience: s("audience") }, done: "Splits saved." },
  media_remove: { fn: "run_media_remove", args: { p_id: id("id") }, done: "Taken off this run." },
  fee_add: { table: "entry_fees", args: { event_name: s("event_name", FIELD.place), paid_on: s("paid_on", FIELD.date), amount_cents: cents("amount"), client_uuid: client() }, done: "Fee saved. Only you see it." },
  goal_add: { table: "season_goals", args: { season: int("season"), kind: s("kind"), label: s("label"), target: num("target"), client_uuid: client() }, done: "Goal saved." },
  review_confirm: { fn: "review_run", args: { p_run: id("run"), p_kind: fixed("confirm"), p_note: fixed(null), p_evidence: fixed(null), p_client: client() }, done: "Thanks. Your confirm counts." },
  review_flag: { fn: "review_run", args: { p_run: id("run"), p_kind: fixed("flag"), p_note: s("note", FIELD.note), p_evidence: fixed(null), p_client: client() }, done: "Flagged. A reviewer looks at it next." },
  review_undo: { fn: "unreview_run", args: { p_run: id("run") }, done: "Your vote is taken back." },
  run_appeal: { fn: "appeal_run", args: { p_run: id("run"), p_reason: reason }, done: "Appeal sent. An admin decides." },
  run_decide: { fn: "admin_decide_run", args: { p_run: id("run"), p_decision: s("decision"), p_reason: reason }, done: "Decided and logged." },
  horse_link: { fn: "link_result_to_horse", args: { p_source: s("source"), p_ref: s("ref"), p_animal: id("animal"), p_barn_name: s("barn_name") }, done: "Linked to your horse." },
  horse_unlink: { fn: "unlink_result_horse", args: { p_link: id("link") }, done: "Link removed." },
  records_claim: { fn: "claim_rider_record", args: { p_source: s("source"), p_ref: s("ref"), p_name: s("name"), p_member_no: s("member_no", FIELD.score), p_client: client() }, done: "Claim sent. You'll hear when it is checked." },
  claim_decide: { fn: "admin_decide_record_claim", args: { p_claim: id("claim"), p_status: s("status"), p_reason: reason }, done: "Decided and logged." },
  result_consent: { fn: "give_result_consent", args: { p_result: id("result") }, done: "Thanks. It shows now." },
  correction_ask: { fn: "request_correction", args: { p_source: s("source"), p_ref: s("ref"), p_association: s("association"), p_what: s("what", FIELD.note), p_evidence: s("evidence", FIELD.link), p_event_date: s("event_date", FIELD.date), p_client: client() }, done: "Saved. We send it on and track it." },
  correction_set: { fn: "admin_set_correction", args: { p_id: id("id"), p_status: s("status"), p_reason: reason }, done: "Updated and logged." },
  follow: { fn: "follow_target", args: { p_kind: s("kind"), p_ref: s("ref"), p_label: s("label", FIELD.place), p_alerts: list("alerts"), p_hold: bool("hold"), p_audience: s("audience") }, done: "Following. Alerts come when results post." },
  unfollow: { fn: "unfollow_target", args: { p_kind: s("kind"), p_ref: s("ref") }, done: "Stopped following." },
  lead_set: { fn: "set_follow_lead", args: { p_kind: s("kind"), p_ref: s("ref"), p_minutes: num("minutes") }, done: "Saved. Class coming up arrives that far ahead." },
  pin_set: { fn: "pin_result_follow", args: { p_kind: s("kind"), p_ref: s("ref"), p_order: num("order") }, done: "Pins saved." },
  event_page: { fn: "set_result_event_page", args: { p_event: id("event"), p_slug: s("slug", FIELD.query), p_audience: s("audience"), p_paused: bool("paused") }, done: "Results page saved." },
  rider_name: { fn: "set_rider_name_choice", args: { p_rider: id("rider"), p_initials: bool("initials") }, done: "Saved. Visitors and public results pages show the name your way." },
  challenge_start: { fn: "start_challenge", args: { p_title: s("title"), p_kind: s("kind"), p_starts: s("starts", FIELD.date), p_ends: s("ends", FIELD.date), p_barn: id("barn"), p_audience: s("audience") }, done: "Challenge started. Share it with your barn." },
  challenge_join: { fn: "join_challenge", args: { p_challenge: id("challenge") }, done: "You're in." },
  pick_make: { fn: "make_fan_pick", args: { p_pick: id("pick"), p_win: s("win"), p_top5: list("top5") }, done: "Pick saved. Points only, never money." },
  trivia_answer: { fn: "answer_trivia", args: { p_question: id("question"), p_choice: int("choice") }, done: "Answer saved." },
  pick_open: { fn: "admin_open_fan_pick", args: { p_title: s("title"), p_event_ref: s("event_ref"), p_class: s("class"), p_choices: lines("choices"), p_locks: s("locks", FIELD.board) }, done: "Pick opened and logged." },
  pick_score: { fn: "admin_score_fan_pick", args: { p_pick: id("pick"), p_winner: s("winner"), p_top5: lines("top5") }, done: "Scored and logged." },
  default_set: { fn: "admin_set_result_audience_default", args: { p_key: s("key"), p_audience: s("audience"), p_reason: reason }, done: "Default saved and logged." },
  source_set: { fn: "admin_set_results_source", args: { p_key: s("key"), p_released: bool("released"), p_killed: bool("killed"), p_reason: reason }, done: "Source saved and logged." },
  switch_set: { fn: "admin_set_flag", args: { p_key: s("key"), p_enabled: bool("enabled"), p_note: reason }, done: "Switch saved and logged." },
  setting_set: { fn: "admin_set_setting", args: { p_key: s("key"), p_value: num("value"), p_reason: reason }, done: "Setting saved and logged." },
  list_item_set: { fn: "admin_set_results_list_item", args: { p_list: s("list"), p_item: s("item"), p_label: s("label", FIELD.place), p_extra: fixed(null), p_sort: int("sort"), p_enabled: bool("enabled"), p_reason: reason }, done: "List saved and logged." },
  check_set: { fn: "admin_set_results_list_item", args: { p_list: fixed("auto_check_rules"), p_item: s("item"), p_label: s("label", FIELD.place), p_extra: checkExtra, p_sort: int("sort"), p_enabled: bool("enabled"), p_reason: reason }, done: "Check saved and logged." },
  board_save: { fn: "admin_save_standings_board", args: { p_board: board(), p_reason: reason }, done: "Board saved and logged." },
  trivia_add: { fn: "admin_add_trivia", args: { p_asked_on: s("asked_on", FIELD.date), p_question: s("question", FIELD.place), p_choices: lines("choices"), p_answer: int("answer"), p_source: s("source", FIELD.place), p_reason: reason }, done: "Question added and logged." },
};

// Database refusals come back as "HG_CODE: words"; members see the words only.
export function plainError(message: string | undefined): string {
  const m = /HG_[A-Z_]+:\s*(.+)$/.exec(message ?? "");
  if (m?.[1]) return m[1].charAt(0).toUpperCase() + m[1].slice(1) + ".";
  if (/permission|row-level|not allowed|only an admin|only the/i.test(message ?? "")) return "You can't do that here.";
  return "That didn't save. Try again in a minute.";
}
