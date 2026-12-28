// Deleting the people, pages, posts, tickets and suggestions that hold Admin and Support's records (20261228000000 to 000900).
// It works on its own copy of the database. A row added and then emptied inside one transaction is checked again by Postgres
// although its link didn't change, which never happens to a member's saved rows, so here everything is saved for good first.
// Staff people can only be deleted with Accounts' database files (20261226212900) in place: the older logs and hide guards refuse
// it until then. Without them this test asks for exactly that refusal; with them everybody must go.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_admin_deletes.mjs
import pg from "pg";

const home = new URL(process.env.DATABASE_URL), from = decodeURIComponent(home.pathname.slice(1)), copy = `admin_deletes_${process.pid}`;
const beside = async (sql) => { const u = new URL(home); u.pathname = "/template1"; const c = new pg.Client({ connectionString: u.href }); await c.connect(); try { await c.query(sql); } finally { await c.end(); } };
await beside(`create database ${copy} template "${from.replaceAll('"', '""')}"`);
const there = new URL(home); there.pathname = `/${copy}`; process.env.DATABASE_URL = there.href;
const { asOwner, check, db, finish } = await import("./harness/rls-harness.mjs");
const { expect, one, rows } = await import("./harness/staff-helpers.mjs");
const { world } = await import("./harness/admin-world.mjs");

// The database clears a deleted person's rows one key at a time, in the order the keys were made. A copy of the live
// database can have them in another order, so each delete is tried with the keys made again in several orders.
const MINE = ["support_desk", "support_sort_rules", "support_tickets", "support_messages", "suggestion_answers", "area_suggestions", "area_suggestion_votes", "staff_notes", "rule_plans", "word_list",
  "hidden_items", "reports", "report_actions", "admins", "help_articles", "impersonation_sessions"].map((t) => `horsegpt.${t}`);
const ORDERS = { "as they are": null, "newest first": "oid desc", "this app first": "not mine, md5(oid::text)", "this app last": "mine, md5(oid::text)", "mixed one way": "md5(oid::text || 'a')", "mixed another way": "md5(oid::text || 'b')" };
async function keysInOrder(by) {
  if (!by) return;
  await asOwner(); const keys = await rows(`select * from (select c.oid, c.conrelid::regclass::text t, c.conname n, pg_get_constraintdef(c.oid) d, c.conrelid::regclass::text = any ($1) mine from pg_constraint c
    where c.contype = 'f' and c.conparentid = 0 and (c.conrelid::regclass::text = any ($1) or c.confrelid in ('auth.users'::regclass, 'horsegpt.accounts'::regclass, 'horsegpt.profiles'::regclass, 'horsegpt.posts'::regclass))) k order by ${by}`, [MINE]);
  await db.query(keys.map((k) => `alter table ${k.t} drop constraint "${k.n}"; alter table ${k.t} add constraint "${k.n}" ${k.d};`).join("\n"));
}
const gone = (...who) => (w) => db.query(`delete from auth.users where id = any ($1)`, [who.map((k) => w[k])]);
const closed = (...who) => async (w) => {
  await db.query(`update horsegpt.system_settings set value = 'true' where key = 'delete_closed_accounts'`); await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set status = 'closed', reactivate_until = now() - interval '1 day' where user_id = any ($1)`, [who.map((k) => w[k])]); await db.query(`set local session_replication_role = origin`);
  const { n } = await one(`select horsegpt.service_purge_closed_accounts(100) n`); expect(n === who.length, `cleaned up ${n} of ${who.length}`);
};
const row = (t, k) => async (w) => { const r = await db.query(`delete from horsegpt.${t} where id = $1`, [w[k]]); expect(r.rowCount === 1, `deleted ${r.rowCount}`); };
const EVERYONE = ["m", "other", "h", "h2", "o"];
const DELETES = { "the member": gone("m"), "who reported": gone("other"), "the helper who hid, answered and planned": gone("h"), "the helper who decided": gone("h2"), "the Owner": gone("o"),
  "everybody at once": gone(...EVERYONE), "the member, by the nightly clean-up": closed("m"), "the helper, by the nightly clean-up": closed("h"), "everybody, by the nightly clean-up": closed(...EVERYONE),
  "the member's page": row("profiles", "page"), "a hidden post": row("posts", "asked"), "a flagged post": row("posts", "flagged"), "the ticket": row("support_tickets", "ticket"),
  "a suggestion others are joined to": row("area_suggestions", "mine"), "the suggestion that was joined": row("area_suggestions", "theirs") };
const LEFT = `select (select count(*) from horsegpt.support_desk d where not exists (select 1 from horsegpt.support_tickets t where t.id = d.ticket_id))
  + (select count(*) from horsegpt.suggestion_answers a where not exists (select 1 from horsegpt.area_suggestions s where s.id = a.suggestion_id))
  + (select count(*) from horsegpt.staff_notes n where not exists (select 1 from auth.users u where u.id = n.member_id))
  + (select count(*) from horsegpt.hidden_items h where not exists (select 1 from auth.users u where u.id = h.owner)) n`;
const troubles = async () => Number((await one(`select count(*) n from core.event_dlq`)).n);
const STAFF = new Set(["the helper who hid, answered and planned", "the helper who decided", "the Owner", "everybody at once", "the helper, by the nightly clean-up", "everybody, by the nightly clean-up"]);
const OLDER_RULE = /^(HG_APPEND_ONLY: audit_log rows cannot be changed or removed|Only an admin can hide or show this)$/;

try {
  const accounts = (await one(`select to_regprocedure('horsegpt._only_link_emptied(jsonb, jsonb, text)') is not null x`)).x;
  await db.query("begin"); const w = await world(); await db.query("commit"); await db.query("reset role");
  for (const [order, by] of Object.entries(ORDERS)) {
    await check(`with the keys ${order}, ${accounts ? "everybody and everything" : "every member, page, post, ticket and suggestion"} holding this app's records can be deleted${accounts ? "" : "; STAFF CAN'T YET, that waits for Accounts"}`, async () => {
      await keysInOrder(by); const before = await troubles(), bad = [];
      for (const [what, run] of Object.entries(DELETES)) {
        const refused = !accounts && STAFF.has(what); let said = "";
        await asOwner(); await db.query("savepoint one_delete");
        try { await run(w); await db.query("set constraints all immediate"); const left = Number((await one(LEFT)).n), more = (await troubles()) - before; if (left || more) said = `${left} rows left behind, ${more} new troubles`; }
        catch (e) { said = e.message; }
        if (refused ? !OLDER_RULE.test(said) : said) bad.push(`${what}: ${said || "went, although Accounts isn't here: take the exception out of this test"}`);
        await db.query("rollback to savepoint one_delete");
      }
      expect(bad.length === 0, bad.join("\n       "));
    });
  }
} catch (e) { await db.query("rollback"); await check("the sample records could be made", async () => { throw e; }); }
await finish(() => beside(`drop database ${copy} with (force)`));
