import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";

// Member reads for the StatBook screens (review, my results, following, games, arenas, corrections). Row security
// decides what each member sees; these only ask. Every read returns rows or an empty list with ok=false on error.
export type Rows<T> = { ok: boolean; rows: T[] };
type Q = PromiseLike<{ data: unknown; error: unknown }>;
async function rows<T>(q: Q): Promise<Rows<T>> {
  const { data, error } = await q;
  return { ok: !error, rows: (data ?? []) as T[] };
}
const me = async () => (await getMe())?.userId ?? null;

export type ReviewRun = { id: string; event_name: string | null; class_name: string | null; run_on: string; time_text: string | null;
  place: number | null; rider_name: string | null; horse_name: string | null; verification: string; owner_id: string };
export async function reviewQueue(limit: number): Promise<Rows<ReviewRun> & { mine: Map<string, string> }> {
  const sb = await supabaseServer(), uid = await me();
  const r = await rows<ReviewRun>(sb.from("app_runs").select("id,event_name,class_name,run_on,time_text,place,rider_name,horse_name,verification,owner_id")
    .in("verification", ["unverified", "pending"]).neq("owner_id", uid ?? "").order("run_on", { ascending: false }).limit(limit));
  const v = await rows<{ run_id: string; kind: string }>(sb.from("result_reviews").select("run_id,kind").eq("member_id", uid ?? "").in("run_id", r.rows.map((x) => x.id)));
  return { ...r, mine: new Map(v.rows.map((x) => [x.run_id, x.kind])) };
}

// The rider's own runs an automatic check is holding, with the reasons (20261219074100).
export type HeldRun = { run_id: string; event_name: string | null; run_on: string; time_text: string | null; reasons: string[] };
export async function myHeldRuns(limit: number): Promise<Rows<HeldRun>> {
  const sb = await supabaseServer();
  return rows<HeldRun>(sb.rpc("my_held_runs" as never, { p_limit: limit } as never));
}

export type Fee = { id: string; event_name: string; paid_on: string; amount_cents: number; what: string | null; audience: string };
export type RunFee = { run_id: string; entry_fee_cents: number | null };
export type Goal = { id: string; season: number; kind: string; label: string; target: number | null; audience: string };
export type RiderPage = { id: string; name: string; show_initials: boolean | null };
export async function myMoney() {
  const sb = await supabaseServer(), uid = await me();
  const [fees, runFees, goals, pages] = await Promise.all([
    rows<Fee>(sb.from("entry_fees").select("id,event_name,paid_on,amount_cents,what,audience").eq("member_id", uid ?? "").order("paid_on", { ascending: false })),
    rows<RunFee>(sb.rpc("my_run_fees" as never)),
    rows<Goal>(sb.from("season_goals").select("id,season,kind,label,target,audience").eq("member_id", uid ?? "").order("season", { ascending: false })),
    rows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("owner_id", uid ?? "").eq("kind", "rider")),
  ]);
  const prefs = await rows<{ rider_profile_id: string; show_initials: boolean }>(
    sb.from("result_rider_prefs").select("rider_profile_id,show_initials").in("rider_profile_id", pages.rows.map((p) => p.id)));
  const pref = new Map(prefs.rows.map((p) => [p.rider_profile_id, p.show_initials]));
  return { fees, runFees, goals, riderPages: pages.rows.map((p): RiderPage => ({ ...p, show_initials: pref.get(p.id) ?? null })) };
}

export type Follow = { id: string; target_kind: string; target_ref: string; target_label: string | null; alert_kinds: string[]; audience: string; pin_order: number | null; lead_minutes: number | null };
export type AlertSent = { id: string; target_label?: string | null; target_kind: string; target_ref: string; kind: string; sent_at: string; opened_at: string | null };
export async function myFollows(limit: number) {
  const sb = await supabaseServer(), uid = await me();
  const [f, a] = await Promise.all([
    rows<Follow>(sb.from("result_follows").select("id,target_kind,target_ref,target_label,alert_kinds,audience,pin_order,lead_minutes").eq("member_id", uid ?? "").order("created_at", { ascending: false })),
    rows<AlertSent>(sb.from("result_alert_log").select("id,target_kind,target_ref,kind,sent_at,opened_at").eq("member_id", uid ?? "").order("sent_at", { ascending: false }).limit(limit)),
  ]);
  return { follows: f, alerts: a };
}

export type Claim = { id: string; source: string; ref: string; rider_name: string; status: string; reason: string | null; created_at: string; member_id: string };
export type Correction = { id: string; source: string; ref: string; association: string; what: string; status: string; deadline: string | null; created_at: string };
export async function myClaimsAndCorrections() {
  const sb = await supabaseServer(), uid = await me();
  const [c, k] = await Promise.all([
    rows<Claim>(sb.from("rider_record_claims").select("id,source,ref,rider_name,status,reason,created_at,member_id").eq("member_id", uid ?? "").order("created_at", { ascending: false })),
    rows<Correction>(sb.from("result_corrections").select("id,source,ref,association,what,status,deadline,created_at").eq("member_id", uid ?? "").order("created_at", { ascending: false })),
  ]);
  return { claims: c, corrections: k };
}

export type Arena = { id: string; name: string; city: string | null; state: string | null; pen_size: string | null; ground: string | null; pattern_notes: string | null };
export type ArenaRecord = { arena_id: string; discipline: string | null; season: number; runs: number; best_time: number | null; best_horse: string | null; best_rider: string | null };
export async function arenas(limit: number) {
  const sb = await supabaseServer();
  const a = await rows<Arena>(sb.from("arenas").select("id,name,city,state,pen_size,ground,pattern_notes").order("name").limit(limit));
  const r = await rows<ArenaRecord>(sb.from("arena_records").select("arena_id,discipline,season,runs,best_time,best_horse,best_rider").in("arena_id", a.rows.map((x) => x.id)));
  return { arenas: a, records: r };
}

export type Challenge = { id: string; title: string; kind: string; starts_on: string; ends_on: string; creator_id: string; scored_at: string | null };
export type ChallengeMember = { challenge_id: string; member_id: string; points: number | null };
export async function challenges(limit: number) {
  const sb = await supabaseServer();
  const c = await rows<Challenge>(sb.from("result_challenges").select("id,title,kind,starts_on,ends_on,creator_id,scored_at").order("starts_on", { ascending: false }).limit(limit));
  const m = await rows<ChallengeMember>(sb.from("challenge_members").select("challenge_id,member_id,points").in("challenge_id", c.rows.map((x) => x.id)));
  return { challenges: c, members: m, me: await me() };
}

export type Pick = { id: string; title: string; event_ref: string; class_name: string | null; choices: string[]; locks_at: string; status: string; winner: string | null };
export type Trivia = { id: string; asked_on: string; question: string; choices: string[]; source_ref: string };
export async function games(limit: number) {
  const sb = await supabaseServer(), uid = await me();
  const [p, mine, t, answered, board] = await Promise.all([
    rows<Pick>(sb.from("fan_picks").select("id,title,event_ref,class_name,choices,locks_at,status,winner").order("locks_at", { ascending: false }).limit(limit)),
    rows<{ pick_id: string; choice_win: string; points: number }>(sb.from("fan_pick_entries").select("pick_id,choice_win,points").eq("member_id", uid ?? "")),
    rows<Trivia>(sb.from("trivia_questions").select("id,asked_on,question,choices,source_ref").order("asked_on", { ascending: false }).limit(limit)),
    rows<{ question_id: string; correct: boolean }>(sb.from("trivia_answers").select("question_id,correct").eq("member_id", uid ?? "")),
    rows<{ member_id: string; points: number }>(sb.rpc("fan_leaderboard" as never, { p_limit: limit } as never)),
  ]);
  return { picks: p, myPicks: new Map(mine.rows.map((x) => [x.pick_id, x])), trivia: t, answered: new Map(answered.rows.map((x) => [x.question_id, x.correct])), board, me: uid };
}

export type PublicLine = { event_name: string; starts_on: string; city: string | null; class_name: string | null; division: string | null; go_round: number | null;
  place: number | null; time_text: string | null; score: number | null; money_cents: number | null; no_time_code: string | null; horse_name: string | null;
  rider_name: string | null; status: string | null; as_of: string | null; paused: boolean };
export async function publicEventView(slug: string) {
  const sb = await supabaseServer();
  return rows<PublicLine>(sb.rpc("results_public_view" as never, { p_slug: slug } as never));
}

export type BoardRow = { id: string; title: string; association: string; board_group: string; qualify_count: number | null; cut_label: string | null; official_url: string | null };
export type Snap = { board_id: string; season: number; taken_at: string; rank: number; name: string; ref: string | null };
export async function boardsWithLastSnapshot(limit: number) {
  const sb = await supabaseServer();
  const b = await rows<BoardRow>(sb.from("standings_boards").select("id,title,association,board_group,qualify_count,cut_label,official_url").eq("enabled", true).order("sort"));
  const s = await rows<Snap>(sb.from("standings_snapshots").select("board_id,season,taken_at,rank,name,ref").in("board_id", b.rows.map((x) => x.id)).order("taken_at", { ascending: false }).limit(limit));
  const last = new Map<string, Snap[]>();
  for (const r of s.rows) {
    const have = last.get(r.board_id);
    if (!have) last.set(r.board_id, [r]);
    else if (have[0]?.taken_at === r.taken_at) have.push(r);
  }
  return { boards: b, last };
}

// The Admin list of lead times for "Class coming up" (minutes), read from settings.
export async function alertLeads(): Promise<number[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("results_settings" as never);
  const v = ((data ?? []) as { key: string; value: unknown }[]).find((r) => r.key === "results_alert_lead_minutes")?.value;
  return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [];
}

// Who sees a new run by default (the Admin default "run", which starts Public); the member can change it per run.
export async function runAudienceDefault(): Promise<string> {
  const sb = await supabaseServer();
  const { data } = await sb.from("result_audience_defaults").select("default_audience").eq("key", "run").maybeSingle();
  return (data as { default_audience?: string } | null)?.default_audience ?? "public";
}
