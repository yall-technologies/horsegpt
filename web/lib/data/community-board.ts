import "server-only";
import { cache } from "react";
import { db } from "./db";
import { isMissing, loadRows, type Loaded } from "./safe";

// Community: fundraisers, jobs, rescue and rehoming, meet horse people, fan judging and fantasy.
// Tables and functions: web/supabase/migrations/20261216320000_horsegpt_community.sql.
// Reads return Loaded<T> ({ rows, state }): "missing" (not switched on yet) shows the empty state, "error" the error state.
// Writes return Done: a plain-words message the screen shows.

export type Done<T = string> = { ok: true; id: T } | { ok: false; error: string };
type PgErr = { code?: string; message?: string } | null;

const NOT_READY = "This isn't switched on yet. Nothing was saved.";
const FAILED = "That didn't save. Check your signal and try again.";
const KNOWN: [RegExp, string][] = [
  [/HG_OWN_ITEM/, "That's your own post."],
  [/HG_CLOSED/, "This is closed now."],
  [/HG_LIMIT|HG_RATE_LIMIT/, "You've done that a lot today. Try again tomorrow."],
  [/HG_AMOUNT/, "Give between $1 and $10,000."],
  [/HG_NO_CARD/, "Make your card first, then you can wave."],
  [/HG_LOCKED/, "Picks closed when the event started."],
  [/HG_BUDGET/, "That's over the 100-point budget."],
  [/HG_PICKS/, "Pick 1 to 5 runs."],
  [/HG_DUPLICATE/, "Each run can only be picked once."],
  [/HG_NOTE/, "Write a short message first."],
  [/HG_NOT_FOUND/, "That isn't here any more. Reload the page."],
  [/row-level security|permission denied|42501/, "You can't change that."],
];
export function errorText(e: PgErr): string {
  if (!e) return FAILED;
  if (isMissing(e)) return NOT_READY;
  const m = `${e.message ?? ""} ${e.code ?? ""}`;
  const hit = KNOWN.find(([re]) => re.test(m));
  if (!hit) console.error("[community data]", e.message ?? e);
  return hit ? hit[1] : FAILED;
}
function fail(e: PgErr): { ok: false; error: string } {
  return { ok: false, error: errorText(e) };
}
const SIGN_IN = { ok: false as const, error: "Sign in again to save." };

export const myId = cache(async () => (await db()).userId);

// ---------------------------------------------------------------------------
// Pages the member runs (for fundraisers, jobs and rescue listings).
export type MyPage = { id: string; name: string; kind: string; slug: string };
export const myPages = cache(async (): Promise<Loaded<MyPage>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<MyPage>(sb.from("profiles").select("id,name,kind,slug").eq("owner_id", userId)
    .in("kind", ["farm", "organization", "business"]).order("name").limit(50));
});

/** Signed links for photos in the private "photos" bucket (one hour). */
export async function photoUrls(paths: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const out = new Map<string, string>();
  if (!list.length) return out;
  try {
    const { sb } = await db();
    const { data } = await sb.storage.from("photos").createSignedUrls(list, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  } catch { /* photos are optional */ }
  return out;
}
export const ownPhoto = (path: string, userId: string) => /^[0-9a-f-]{36}\/community\/[A-Za-z0-9_.-]{1,120}$/.test(path) && path.startsWith(`${userId}/`);

// ---------------------------------------------------------------------------
// Fundraisers
export type Fundraiser = {
  id: string; profile_id: string; created_by: string; title: string; story: string; goal_cents: number; photo_path: string | null;
  ends_on: string | null; thank_you: string | null; status: "open" | "closed"; created_at: string;
  profile: { name: string; slug: string; kind: string } | null;
};
export type Progress = { fundraiser_id: string; raised_cents: number; donors: number };
export type Donor = { id: string; name: string | null; amount_cents: number; message: string | null; paid_at: string | null; mine: boolean };
const F_COLS = "id,profile_id,created_by,title,story,goal_cents,photo_path,ends_on,thank_you,status,created_at,profile:profiles(name,slug,kind)";

export async function listFundraisers(opts: { status?: "open" | "closed"; profileIds?: string[] } = {}): Promise<Loaded<Fundraiser>> {
  const { sb } = await db();
  let q = sb.from("fundraisers").select(F_COLS);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.profileIds) q = q.in("profile_id", opts.profileIds.length ? opts.profileIds : ["00000000-0000-0000-0000-000000000000"]);
  return loadRows<Fundraiser>(q.order("created_at", { ascending: false }).limit(100));
}
export async function getFundraiser(id: string): Promise<Loaded<Fundraiser>> {
  const { sb } = await db();
  return loadRows<Fundraiser>(sb.from("fundraisers").select(F_COLS).eq("id", id).limit(1));
}
export async function fundraiserProgress(ids: string[]): Promise<Map<string, Progress>> {
  const out = new Map<string, Progress>();
  if (!ids.length) return out;
  const { sb } = await db();
  const r = await loadRows<Progress>(sb.rpc("fundraiser_progress", { p_ids: ids }));
  for (const p of r.rows) out.set(p.fundraiser_id, { ...p, raised_cents: Number(p.raised_cents), donors: Number(p.donors) });
  return out;
}
export async function fundraiserDonors(id: string): Promise<Loaded<Donor>> {
  const { sb } = await db();
  return loadRows<Donor>(sb.rpc("fundraiser_donors", { p_fundraiser: id }));
}

export type FundraiserInput = { title: string; story: string; goal_cents: number; ends_on: string | null; photo_path?: string | null; thank_you: string | null };
export async function createFundraiser(profileId: string, f: FundraiserInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("fundraisers").insert({ profile_id: profileId, ...f }).select("id").single();
  return error || !data ? fail(error) : { ok: true, id: (data as { id: string }).id };
}
export async function updateFundraiser(id: string, patch: Partial<FundraiserInput> & { status?: "open" | "closed"; closed_at?: string | null }): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("fundraisers").update(patch).eq("id", id).select("id");
  if (error) return fail(error);
  return data?.length ? { ok: true, id } : { ok: false, error: "Only the page's admins can change this." };
}
export async function deleteFundraiser(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("fundraisers").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return data?.length ? { ok: true, id } : { ok: false, error: "A fundraiser that has had gifts can be closed, not deleted." };
}
export async function startDonation(fundraiserId: string, cents: number, showName: boolean, message: string | null): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("donation_start", { p_fundraiser: fundraiserId, p_amount_cents: cents, p_show_name: showName, p_message: message });
  return error || !data ? fail(error) : { ok: true, id: String(data) };
}
export async function setDonationSession(donationId: string, session: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("donation_set_session", { p_donation: donationId, p_session: session });
  return error ? fail(error) : { ok: true, id: donationId };
}
export async function confirmDonation(donationId: string, session: string): Promise<Done> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("donation_confirm", { p_donation: donationId, p_session: session });
  return error || !data ? fail(error) : { ok: true, id: String(data) };
}
export async function myDonation(id: string): Promise<{ id: string; fundraiser_id: string; amount_cents: number; status: string; stripe_session: string | null } | null> {
  const { sb, userId } = await db();
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await sb.from("fundraiser_donations").select("id,fundraiser_id,amount_cents,status,stripe_session").eq("id", id).eq("donor_id", userId).maybeSingle();
  return (data as never) ?? null;
}

// ---------------------------------------------------------------------------
// Jobs
export type Job = {
  id: string; poster_id: string; profile_id: string | null; kind: "job" | "working_student"; role: string; discipline: string | null;
  city: string | null; state: string | null; pay_text: string | null; housing: boolean; start_on: string | null; details: string | null;
  status: "open" | "filled"; created_at: string; profile: { name: string; slug: string } | null;
};
export type JobFilters = { kind?: string; discipline?: string; state?: string; housing?: boolean; q?: string; tab?: "all" | "saved" | "mine" };
const J_COLS = "id,poster_id,profile_id,kind,role,discipline,city,state,pay_text,housing,start_on,details,status,created_at,profile:profiles(name,slug)";

export async function savedJobIds(): Promise<Set<string>> {
  const { sb, userId } = await db();
  if (!userId) return new Set();
  const r = await loadRows<{ job_id: string }>(sb.from("job_saves").select("job_id").eq("user_id", userId).limit(500));
  return new Set(r.rows.map((x) => x.job_id));
}
export async function listJobs(f: JobFilters, saved: Set<string>): Promise<Loaded<Job>> {
  const { sb, userId } = await db();
  let q = sb.from("jobs").select(J_COLS);
  if (f.tab === "mine") q = q.eq("poster_id", userId ?? "");
  else q = q.eq("status", "open");
  if (f.tab === "saved") q = q.in("id", saved.size ? [...saved] : ["00000000-0000-0000-0000-000000000000"]);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.discipline) q = q.eq("discipline", f.discipline);
  if (f.state) q = q.eq("state", f.state);
  if (f.housing) q = q.eq("housing", true);
  if (f.q) q = q.ilike("role", `%${f.q.replace(/[%_,()]/g, " ")}%`);
  return loadRows<Job>(q.order("created_at", { ascending: false }).limit(100));
}
export async function getJob(id: string): Promise<Loaded<Job>> {
  const { sb } = await db();
  return loadRows<Job>(sb.from("jobs").select(J_COLS).eq("id", id).limit(1));
}
export type Applicant = { id: string; applicant_id: string; name: string; note: string; created_at: string };
export async function jobApplicants(id: string): Promise<Loaded<Applicant>> {
  const { sb } = await db();
  return loadRows<Applicant>(sb.rpc("job_applicants", { p_job: id }));
}
export async function myApplication(jobId: string): Promise<{ note: string; created_at: string } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<{ note: string; created_at: string }>(sb.from("job_applications").select("note,created_at").eq("job_id", jobId).eq("applicant_id", userId).limit(1));
  return r.rows[0] ?? null;
}
export type JobInput = {
  kind: "job" | "working_student"; role: string; discipline: string | null; city: string | null; state: string | null;
  pay_text: string | null; housing: boolean; start_on: string | null; details: string | null; profile_id: string | null;
};
export async function createJob(j: JobInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("jobs").insert(j).select("id").single();
  return error || !data ? fail(error) : { ok: true, id: (data as { id: string }).id };
}
export async function updateJob(id: string, patch: Partial<JobInput> & { status?: "open" | "filled"; filled_at?: string | null }): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("jobs").update(patch).eq("id", id).eq("poster_id", userId).select("id");
  if (error) return fail(error);
  return data?.length ? { ok: true, id } : { ok: false, error: "Only the person who posted it can change it." };
}
export async function deleteJob(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("jobs").delete().eq("id", id).eq("poster_id", userId);
  return error ? fail(error) : { ok: true, id };
}
export async function setJobSaved(id: string, on: boolean): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = on
    ? await sb.from("job_saves").upsert({ user_id: userId, job_id: id }, { onConflict: "user_id,job_id", ignoreDuplicates: true })
    : await sb.from("job_saves").delete().eq("user_id", userId).eq("job_id", id);
  return error ? fail(error) : { ok: true, id };
}
export async function applyToJob(id: string, note: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("job_apply", { p_job: id, p_note: note });
  return error ? fail(error) : { ok: true, id: String(data ?? id) };
}

// ---------------------------------------------------------------------------
// Rescue, adoption and rehoming
export type Listing = {
  id: string; kind: "adoption" | "rehoming"; profile_id: string | null; owner_id: string; horse_name: string; breed: string | null;
  sex: string; age_years: number | null; height_hh: number | null; color: string | null; city: string | null; state: string | null;
  fee_text: string | null; suited_for: string | null; story: string; photo_path: string | null; status: "available" | "pending" | "adopted";
  created_at: string; profile: { name: string; slug: string } | null;
};
export type ListingFilters = { kind?: string; state?: string; sex?: string; show?: "available" | "all" | "mine" };
const L_COLS = "id,kind,profile_id,owner_id,horse_name,breed,sex,age_years,height_hh,color,city,state,fee_text,suited_for,story,photo_path,status,created_at,profile:profiles(name,slug)";

export async function listListings(f: ListingFilters): Promise<Loaded<Listing>> {
  const { sb, userId } = await db();
  let q = sb.from("rehoming_listings").select(L_COLS);
  if (f.show === "mine") q = q.eq("owner_id", userId ?? "");
  else if (f.show !== "all") q = q.neq("status", "adopted");
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.state) q = q.eq("state", f.state);
  if (f.sex) q = q.eq("sex", f.sex);
  return loadRows<Listing>(q.order("created_at", { ascending: false }).limit(100));
}
export async function getListing(id: string): Promise<Loaded<Listing>> {
  const { sb } = await db();
  return loadRows<Listing>(sb.from("rehoming_listings").select(L_COLS).eq("id", id).limit(1));
}
export type Enquiry = { id: string; sender_id: string; name: string; message: string; created_at: string };
export async function listingEnquiries(id: string): Promise<Loaded<Enquiry>> {
  const { sb } = await db();
  return loadRows<Enquiry>(sb.rpc("rehoming_enquiries_for", { p_listing: id }));
}
export async function myEnquiry(id: string): Promise<{ message: string; created_at: string } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<{ message: string; created_at: string }>(sb.from("rehoming_enquiries").select("message,created_at").eq("listing_id", id).eq("sender_id", userId).limit(1));
  return r.rows[0] ?? null;
}
export type ListingInput = Omit<Listing, "id" | "owner_id" | "status" | "created_at" | "profile">;
export async function createListing(l: ListingInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("rehoming_listings").insert(l).select("id").single();
  return error || !data ? fail(error) : { ok: true, id: (data as { id: string }).id };
}
export async function updateListing(id: string, patch: Partial<ListingInput> & { status?: Listing["status"]; adopted_at?: string | null }): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("rehoming_listings").update(patch).eq("id", id).select("id");
  if (error) return fail(error);
  return data?.length ? { ok: true, id } : { ok: false, error: "Only the person or rescue that listed this horse can change it." };
}
export async function deleteListing(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("rehoming_listings").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return data?.length ? { ok: true, id } : { ok: false, error: "Only the person or rescue that listed this horse can remove it." };
}
export async function enquire(id: string, message: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("rehoming_enquire", { p_listing: id, p_message: message });
  return error ? fail(error) : { ok: true, id };
}

// ---------------------------------------------------------------------------
// Meet horse people
export type MeetKind = "buddy" | "dating";
export type MyCard = {
  kind: MeetKind; headline: string | null; about: string | null; disciplines: string[]; city: string | null; state: string | null;
  looking_for: string[]; adult_confirmed_at: string | null; visible: boolean;
};
export type Card = {
  user_id: string; name: string; headline: string | null; about: string | null; disciplines: string[]; city: string | null;
  state: string | null; looking_for: string[]; i_waved: boolean; waved_me: boolean;
};
export type Wave = { user_id: string; name: string; headline: string | null; city: string | null; state: string | null; waved_at?: string; matched_at?: string };

export async function myCards(): Promise<Loaded<MyCard>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<MyCard>(sb.from("meet_cards").select("kind,headline,about,disciplines,city,state,looking_for,adult_confirmed_at,visible").eq("user_id", userId));
}
/** true = under 18 by the account's age record; false = adult or not known to be under 18; null = couldn't check. */
export const amIMinor = cache(async (): Promise<boolean | null> => {
  const { sb, userId } = await db();
  if (!userId) return null;
  try {
    const { data, error } = await sb.rpc("is_minor_account", { p_user: userId });
    if (error) return isMissing(error) ? false : null;
    return data === true;
  } catch {
    return null;
  }
});
export async function browseCards(kind: MeetKind, f: { state?: string; discipline?: string; looking?: string }): Promise<Loaded<Card>> {
  const { sb } = await db();
  return loadRows<Card>(sb.rpc("meet_browse", { p_kind: kind, p_state: f.state || null, p_discipline: f.discipline || null, p_looking: f.looking || null }));
}
export async function waveInbox(kind: MeetKind): Promise<Loaded<Wave>> {
  const { sb } = await db();
  return loadRows<Wave>(sb.rpc("meet_inbox", { p_kind: kind }));
}
export async function connections(kind: MeetKind): Promise<Loaded<Wave>> {
  const { sb } = await db();
  return loadRows<Wave>(sb.rpc("meet_connections", { p_kind: kind }));
}
export async function saveCard(c: Omit<MyCard, "adult_confirmed_at"> & { adult_confirmed: boolean }): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { adult_confirmed, ...rest } = c;
  const row = { ...rest, user_id: userId, ...(c.kind === "dating" && adult_confirmed ? { adult_confirmed_at: new Date().toISOString() } : {}) };
  const { error } = await sb.from("meet_cards").upsert(row, { onConflict: "user_id,kind" });
  return error ? fail(error) : { ok: true, id: c.kind };
}
export async function deleteCard(kind: MeetKind): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("meet_cards").delete().eq("user_id", userId).eq("kind", kind);
  return error ? fail(error) : { ok: true, id: kind };
}
export async function wave(to: string, kind: MeetKind, on: boolean): Promise<Done<boolean>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = on ? await sb.rpc("meet_wave", { p_to: to, p_kind: kind }) : await sb.rpc("meet_unwave", { p_to: to, p_kind: kind });
  return error ? fail(error) : { ok: true, id: data === true };
}

// ---------------------------------------------------------------------------
// Fan judging and fantasy
export type GameEvent = {
  id: string; name: string; starts_on: string; ends_on: string | null; city: string | null; state: string | null; status: string;
  classes: number; runs: number; results_in: boolean; my_team: boolean;
};
export type JudgeClass = { id: string; name: string; discipline: string | null; runs: number; scored: number; results_in: boolean };
export type Run = {
  entry_id: string; draw: number | null; horse_name: string | null; rider: string | null; my_score: number | null; official_score: number | null;
  official_place: number | null; official_time: string | null; no_time_code: string | null; crowd_avg: number | null; crowd_n: number | null;
};
export type FantasyEntry = { entry_id: string; class_name: string; horse_name: string | null; rider: string | null; top3: number; cost: number; picked: boolean };
export type BoardTeam = { user_id: string; name: string; picks: string[]; mine: boolean };
export type FantasyResult = { entry_id: string; go_round: number; place: number | null; no_time_code: string | null };

export async function gameEvents(): Promise<Loaded<GameEvent>> {
  const { sb } = await db();
  return loadRows<GameEvent>(sb.rpc("community_events"));
}
export async function gameEvent(id: string): Promise<GameEvent | null> {
  const r = await gameEvents();
  return r.rows.find((e) => e.id === id) ?? null;
}
export async function judgeClasses(eventId: string): Promise<Loaded<JudgeClass>> {
  const { sb } = await db();
  return loadRows<JudgeClass>(sb.rpc("fan_judge_classes", { p_event: eventId }));
}
export async function judgeRuns(classId: string): Promise<Loaded<Run>> {
  const { sb } = await db();
  const r = await loadRows<Run>(sb.rpc("fan_judge_runs", { p_class: classId }));
  const num = (v: unknown) => (v == null ? null : Number(v));
  return { ...r, rows: r.rows.map((x) => ({ ...x, my_score: num(x.my_score), official_score: num(x.official_score), crowd_avg: num(x.crowd_avg) })) };
}
export async function saveFanScore(classId: string, entryId: string, score: number | null): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = score == null
    ? await sb.from("community_fan_scores").delete().eq("user_id", userId).eq("entry_id", entryId)
    : await sb.from("community_fan_scores").upsert({ user_id: userId, class_id: classId, entry_id: entryId, score }, { onConflict: "user_id,entry_id" });
  if (error && /row-level security/.test(error.message ?? "")) return { ok: false, error: "Scores lock once the official result is posted." };
  return error ? fail(error) : { ok: true, id: entryId };
}
export async function fantasyEntries(eventId: string): Promise<Loaded<FantasyEntry>> {
  const { sb } = await db();
  return loadRows<FantasyEntry>(sb.rpc("fantasy_entries", { p_event: eventId }));
}
export async function fantasyBoard(eventId: string): Promise<Loaded<BoardTeam>> {
  const { sb } = await db();
  return loadRows<BoardTeam>(sb.rpc("fantasy_board", { p_event: eventId }));
}
export async function fantasyResults(eventId: string): Promise<Loaded<FantasyResult>> {
  const { sb } = await db();
  return loadRows<FantasyResult>(sb.rpc("fantasy_results", { p_event: eventId }));
}
export async function saveFantasy(eventId: string, picks: string[]): Promise<Done<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("fantasy_save", { p_event: eventId, p_picks: picks });
  return error ? fail(error) : { ok: true, id: Number(data) };
}
