// Corral W14 (Phase 3 Track A), S8 link cards: members read previews; only the server's link reader writes them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_links.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Member", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}
const hash = () => randomUUID().replace(/-/g, "").padEnd(64, "0");

await check("members read link cards; members and visitors can't write them", async () => {
  const A = await member();
  await asOwner();
  const h = hash();
  await db.query(`insert into horsegpt.link_cards (url_hash, url, title, site) values ($1, 'https://example.com/a', 'Sample page', 'example.com')`, [h]);
  await as("authenticated", A);
  const r = await one(`select title from horsegpt.link_cards where url_hash = $1`, [h]);
  expect(r && r.title === "Sample page", "member could not read the card");
  await mustFail(`insert into horsegpt.link_cards (url_hash, url, title) values ($1, 'https://example.com/b', 'x')`, [hash()], /permission denied/);
  await mustFail(`update horsegpt.link_cards set title = 'changed' where url_hash = $1`, [h], /permission denied/);
  await as("anon");
  await mustFail(`select * from horsegpt.link_cards`, [], /permission denied/);
});

await check("cards keep only https addresses (page and picture)", async () => {
  await asOwner();
  await mustFail(`insert into horsegpt.link_cards (url_hash, url) values ($1, 'http://example.com/a')`, [hash()], /check/);
  await mustFail(`insert into horsegpt.link_cards (url_hash, url, image_url) values ($1, 'https://example.com/a', 'http://example.com/x.jpg')`, [hash()], /check/);
});

await check("link reader settings exist with ranges (admins change them on the panel)", async () => {
  await asOwner();
  const rows = (await db.query(`select key, min_value, max_value from horsegpt.system_settings where key in ('social_link_card_days', 'social_link_wait_seconds', 'social_link_cards_per_post')`)).rows;
  expect(rows.length === 3 && rows.every((x) => x.min_value !== null && x.max_value !== null), JSON.stringify(rows));
});

await finish();
