// Test accounts for the parent-view and close-account click-through tests (tests/e2e/parent-close.spec.ts).
// A parent linked to a 13-17 teen (horsegpt_lockbox.guardian_links, approved), the teen follows the parent so the
// parent's "My teen" page has activity, and a separate member who closes and reactivates their account.
// Local test passwords only. Safe to run again: it only adds what is missing.
import pg from "pg";
import { SEED_MEMBER, seedTestMember } from "./seed";

const base = { ...SEED_MEMBER, password: process.env.E2E_MEMBER_PASSWORD ?? SEED_MEMBER.password };
export const SEED_PARENT = { ...base, email: "e2e.parent@example.test", first: "Pat", last: "Parent", horse: "PARENT SAMPLE HORSE" };
export const SEED_TEEN = { ...base, email: "e2e.teen@example.test", first: "Terry", last: "Teen", horse: "TEEN SAMPLE HORSE", age: "13_17" as const };
export const SEED_CLOSER = { ...base, email: "e2e.closer@example.test", first: "Casey", last: "Closer", horse: "CLOSER SAMPLE HORSE" };

export async function seedParentAndTeen(): Promise<{ parentId: string; teenId: string }> {
  const { userId: parentId } = await seedTestMember(SEED_PARENT);
  const { userId: teenId } = await seedTestMember(SEED_TEEN);
  await seedTestMember(SEED_CLOSER);
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await db.connect();
  try {
    await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship, approved_at)
      select gp.link_id, gt.link_id, 'parent', now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
      where gp.user_id = $1 and gt.user_id = $2 and not exists (select 1 from horsegpt_lockbox.guardian_links g
        where g.guardian_link = gp.link_id and g.minor_link = gt.link_id and g.ended_at is null)`, [parentId, teenId]);
    await db.query(`insert into horsegpt.follows (follower, target_kind, target_id)
      select $1, 'member', $2 where not exists (select 1 from horsegpt.follows where follower = $1 and target_kind = 'member' and target_id = $2)`,
      [teenId, parentId]);
    // A closer left closed by an interrupted run starts open again.
    await db.query("begin");
    await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`);
    await db.query(`update horsegpt.accounts set status = 'active', closed_at = null, reactivate_until = null
      where user_id = (select id from auth.users where lower(email) = lower($1)) and status <> 'active'`, [SEED_CLOSER.email]);
    await db.query("commit");
  } finally {
    await db.end();
  }
  return { parentId, teenId };
}
