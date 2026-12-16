// Test data for the community click-through (group b), written straight into the test database. Rows that members
// own are written AS that member (role "authenticated" with their id), so the row-level rules still apply.
// Sample data only: "Sample ..." names and example.test emails.
import pg from "pg";
import { randomUUID } from "node:crypto";

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export type CommunitySeed = {
  me: string;
  pageName: string;
  jobRole: string;
  horseName: string;
  waver: string;
  soonEvent: string;
  soonClass: string;
};

async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

/** True when the community tables exist (the migration and the backend migrations it builds on are in). */
export async function communityReady(): Promise<boolean> {
  try {
    return await withDb(async (c) => Boolean((await c.query(`select to_regclass('horsegpt.fundraisers') is not null as ok`)).rows[0].ok));
  } catch {
    return false;
  }
}

async function as<T>(c: pg.Client, uid: string, text: string, params: unknown[] = []): Promise<T[]> {
  await c.query("begin");
  try {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    await c.query("set local role authenticated");
    const r = (await c.query(text, params)).rows as T[];
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

async function member(c: pg.Client, first: string): Promise<string> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const r = await c.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: r.rows[0].code, first_name: "Sample", last_name: first, residence_state: "TX", is_18_plus: true };
  await c.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}

/** Another member's job, horse and ride-buddy card (with a wave to me), my own farm page, and a show next week. */
export async function seedCommunity(myEmail: string): Promise<CommunitySeed> {
  return withDb(async (c) => {
    const tag = randomUUID().slice(0, 6);
    const me = (await c.query(`select id from auth.users where email = lower($1)`, [myEmail])).rows[0].id as string;
    const other = await member(c, "Poster");
    const jobRole = `Sample groom ${tag}`;
    await as(c, other, `insert into horsegpt.jobs (kind, role, discipline, state, housing, pay_text) values ('job', $1, 'Reining', 'TX', false, '$16 an hour')`, [jobRole]);
    const horseName = `Sample Pony ${tag}`;
    await as(c, other, `insert into horsegpt.rehoming_listings (kind, horse_name, story, state) values ('rehoming', $1, 'Kid safe and easy to catch.', 'TX')`, [horseName]);
    await as(c, other, `insert into horsegpt.meet_cards (kind, headline, state, disciplines, looking_for) values ('buddy', 'Trail rides most Saturdays', 'TX', '{Trail}', '{riding_buddy}')`);
    await c.query(`insert into horsegpt.meet_waves (from_id, to_id, kind) values ($1, $2, 'buddy')`, [other, me]);
    const pageName = `Sample Farm ${tag}`;
    await as(c, me, `insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, $2)`, [`sample-farm-${tag}`, pageName]);
    const producer = await member(c, "Producer");
    await c.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [producer]);
    const [ev] = await as<{ id: string }>(c, producer,
      `insert into horsegpt.events (name, slug, starts_on, status) values ('Sample Winter Classic', $1, current_date + 5, 'published') returning id`, [`sample-classic-${tag}`]);
    const [cls] = await as<{ id: string }>(c, producer,
      `insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open barrels', 'Barrel racing', true) returning id`, [ev.id]);
    for (const [i, h] of ["SAMPLE STAR", "SAMPLE DOC", "SAMPLE JET", "SAMPLE BLUE"].entries()) {
      await c.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, draw_position, status) values ($1, $2, $3, $4, 'Sample Rider', $5, 'entered')`,
        [ev.id, cls.id, producer, h, i + 1]);
    }
    return { me, pageName, jobRole, horseName, waver: "Sample P.", soonEvent: ev.id, soonClass: cls.id };
  });
}

/** Makes an account under 18 (the age field is locked for members, so the test unlocks it for this one change). */
export async function makeMinor(email: string) {
  await withDb(async (c) => {
    await c.query("begin");
    await c.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
    await c.query(`update horsegpt.accounts set adult_on = current_date + 400 where user_id = (select id from auth.users where email = lower($1))`, [email]);
    await c.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
    await c.query("commit");
  });
}
