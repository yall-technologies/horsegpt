// Test account for the per-flow click-through tests: one member who has finished set-up and has a horse,
// a care record, a calendar item, an upload and a result. Safe to run again: it only adds what is missing.
//
// The account is made through the Supabase sign-in API (as a real sign-up, with an invite made the way an
// admin makes one), and its data through the same database functions and tables the app uses, run AS the
// member (role authenticated + their claims), so row security has to allow every row.
//
//   node scripts/seed-test-member.mjs   (needs TEST_DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
// Playwright runs it once before the tests (tests/e2e/global-setup.ts).
import pg from "pg";
import { createHash } from "node:crypto";

export const SEED_MEMBER = {
  email: process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test",
  password: process.env.E2E_MEMBER_PASSWORD ?? "test-password-1234",
  first: "Taylor",
  last: "Seed",
  horse: "SEEDED SAMPLE HORSE",
  barnName: "Sample",
  careTitle: "Spring shots (sample)",
  calendarTitle: "Farrier visit (sample)",
  uploadName: "sample-coggins.pdf",
  result: { event: "Sample Barrel Race", className: "Open 1D", time: "15.432" },
  age: "18_plus" as "18_plus" | "13_17",
};

const dbUrl = () => process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

async function api(path: string, body: unknown, token?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are needed to make the test account");
  const res = await fetch(`${url}/auth/v1${path}`, { method: "POST", headers: { apikey: key, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
}

/** A real sign-up through the sign-in service. A row written straight into auth.users can't sign in there. */
export async function signUpAccount(email: string, password: string, data: Record<string, unknown>): Promise<{ id: string; token: string }> {
  const r = await api("/signup", { email, password, data });
  if (!r.ok) throw new Error(`test account sign-up failed (${r.status}): ${JSON.stringify(r.json)}`);
  return { id: r.json.user.id, token: r.json.access_token };
}

/** Ends every session of a test account, so one made by the sign-up doesn't count as a device. */
export async function signOutAccount(token: string) {
  const r = await api("/logout", {}, token);
  if (!r.ok) throw new Error(`test account sign-out failed (${r.status})`);
}

export async function seedTestMember(m: typeof SEED_MEMBER = SEED_MEMBER): Promise<{ userId: string; horseId: string }> {
  const db = new pg.Client({ connectionString: dbUrl() });
  await db.connect();
  try {
    // 1. The account: an invite for the email, then a real sign-up through the sign-in API.
    let [user] = (await db.query(`select id from auth.users where lower(email) = lower($1)`, [m.email])).rows;
    if (!user) {
      const [inv] = (await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning id, code`, [m.email])).rows;
      await db.query(`insert into horsegpt_lockbox.invite_contacts (invite_id, email) values ($1, lower($2))`, [inv.id, m.email]);
      await signUpAccount(m.email, m.password, { invite_code: inv.code, first_name: m.first, last_name: m.last, residence_state: "UT", age_group: m.age });
      [user] = (await db.query(`select id from auth.users where lower(email) = lower($1)`, [m.email])).rows;
    }
    const uid = user.id;
    await db.query(`update horsegpt.accounts set setup_done_at = coalesce(setup_done_at, now()) where user_id = $1`, [uid]);

    // 2. Everything else, as the member.
    await db.query("begin");
    await db.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`,
      [JSON.stringify({ sub: uid, role: "authenticated" }), uid]);
    await db.query("set local role authenticated");
    const one = async (sql: string, params: unknown[]) => (await db.query(sql, params)).rows[0];

    let horse = await one(`select id from horsegpt.animals where owner_id = $1 and name = $2`, [uid, m.horse]);
    if (!horse) horse = await one(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color, foal_year)
      values ($1, $2, $3, 'Quarter Horse', 'gelding', 'Sorrel', 2016) returning id`, [uid, m.horse, m.barnName]);

    if (!(await one(`select 1 from horsegpt.care_records where animal_id = $1 and title = $2`, [horse.id, m.careTitle])))
      await db.query(`select horsegpt.care_record_add(p_animal => $1, p_area => 'vaccines', p_kind => 'vaccine',
        p_occurred_on => current_date - 7, p_details => '{"product":"Sample 5-way"}'::jsonb, p_title => $2, p_next_due_on => current_date + 358)`,
        [horse.id, m.careTitle]);

    if (!(await one(`select 1 from horsegpt.calendar_events where animal_id = $1 and title = $2`, [horse.id, m.calendarTitle])))
      await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, kind, title, starts_at, all_day, tz, repeat_freq, repeat_interval, visibility)
        values ($1, 'farrier', 'farrier', $2, date_trunc('day', now()) + interval '3 days 15 hours', false, 'America/Denver', 'none', 1, 'shared')`,
        [horse.id, m.calendarTitle]);

    if (!(await one(`select 1 from horsegpt.uploads where owner_id = $1 and file_name = $2`, [uid, m.uploadName]))) {
      const sha = createHash("sha256").update(`${uid}:${m.uploadName}`).digest("hex");
      await db.query(`select horsegpt.upload_create(p_file_path => $1, p_mime => 'application/pdf', p_size => 2048, p_sha256 => $2,
        p_file_name => $3, p_animal_id => $4, p_source => 'drop')`, [`${uid}/seed/${m.uploadName}`, sha, m.uploadName, horse.id]);
    }

    if (!(await one(`select 1 from horsegpt.app_runs where owner_id = $1 and event_name = $2`, [uid, m.result.event])))
      await db.query(`insert into horsegpt.app_runs (animal_id, horse_name, rider_name, event_name, class_name, discipline, run_on,
        time_seconds, time_text, place, source, visibility)
        values ($1, $2, $3, $4, $5, 'barrel racing', current_date - 14, $6::numeric, $6::text, 2, 'typed', 'members')`,
        [horse.id, m.horse, `${m.first} ${m.last}`, m.result.event, m.result.className, m.result.time]);
    await db.query("commit");
    return { userId: uid, horseId: horse.id };
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  } finally {
    await db.end();
  }
}
