import pg from "pg";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { expect } from "@playwright/test";
import { SEED_MEMBER, seedTestMember } from "../fixtures/seed";
import { PASSWORD, sql, uniqueEmail } from "./helpers";
import { inDays, userId } from "./wave6-travel-helpers";
// Shared by the travel tests that need an under 18, a second member's own rights in the database, or a point of their own on the map.

export const MOCK = "http://127.0.0.1:4010";

/** One statement run as a member, so row security and every rule in the database count. */
export async function asMember<T = Record<string, unknown>>(uid: string, text: string, params: unknown[] = []): Promise<T[]> {
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await db.connect();
  try {
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: uid, role: "authenticated" }), uid]);
    await db.query("set local role authenticated");
    const { rows } = await db.query(text, params);
    await db.query("commit");
    return rows as T[];
  } finally { await db.end(); }
}

/** A 13 to 17 year old with a linked parent, following the adults named: the youth rule says yes to those and nobody else. */
export async function makeTeen(first: string, parent: string, follows: string[]) {
  const who = { ...SEED_MEMBER, email: uniqueEmail(first.toLowerCase()), password: PASSWORD, first, last: "Sample", horse: `${first} sample horse`, age: "13_17" as const };
  const { userId: teen } = await seedTestMember(who);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship, approved_at)
    select p.link_id, t.link_id, 'parent', now() from horsegpt_lockbox.links p, horsegpt_lockbox.links t where p.user_id = $1 and t.user_id = $2`, [parent, teen]);
  for (const f of follows) await sql("insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)", [teen, f]);
  return { ...who, id: teen };
}

export async function signIn(page: Page, who: { email: string; password?: string }, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password ?? PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${next}$`));
}

export async function secondPage(browser: Browser, info: TestInfo) {
  const ctx = await browser.newContext({ ...info.project.use });
  return { ctx, page: await ctx.newPage() };
}

/** A US point nobody else has asked about: the app keeps weather answers for some minutes, by point. */
export const ownPoint = () => ({ lat: 31 + Math.floor(Math.random() * 9000) / 10_000, lng: -98 - Math.floor(Math.random() * 9000) / 10_000 });

export async function makeTrip(email: string, title: string, more: Record<string, unknown> = {}) {
  const row = { created_by: await userId(email), title, leave_on: inDays(0), ...more };
  const cols = Object.keys(row);
  const [t] = await sql<{ id: string }>(`insert into horsegpt.trips (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, Object.values(row));
  return t.id;
}

/** Put a member on a trip and have them say yes, through the same doors the screens use. */
export async function bring(owner: string, trip: string, who: string, role: string) {
  await asMember(owner, "select horsegpt.trip_person_add($1, $2, null, $3)", [trip, who, role]);
  await asMember(who, "select horsegpt.trip_person_answer($1, true)", [trip]);
}

/** A haul agreed and marked done by both sides. Gives the request's id. */
export async function doneHaul(hauler: string, rider: string) {
  const [post] = await asMember<{ id: string }>(hauler, "insert into horsegpt.haul_posts (created_by, kind, from_state, to_state, leave_on, spaces) values ($1, 'have_room', 'TX', 'OK', $2, 1) returning id", [hauler, inDays(0)]);
  const [req] = await asMember<{ id: string }>(rider, "select horsegpt.haul_request_send($1, $2::jsonb, null, 'Sample barn', 'Sample arena', 'Room for one?', null) as id", [post.id, JSON.stringify([{ name: "Dusty" }])]);
  await asMember(hauler, "select horsegpt.haul_request_quote($1, 15000)", [req.id]);
  await asMember(rider, "select horsegpt.haul_request_answer($1, 'accept')", [req.id]);
  for (const u of [hauler, rider]) await asMember(u, "select horsegpt.haul_request_answer($1, 'done')", [req.id]);
  return req.id;
}
