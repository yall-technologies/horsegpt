// Messages M15 / W30 (20261219129000_horsegpt_messages_buttons.sql): card buttons open a path inside HorseGPT only,
// at most six, sent with every send rule; only people who can read the message see its buttons.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_buttons.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const btn = (kind, path, label = "Open") => ({ kind, label, app: "marketplace", path });

await check("buttons: sent with the card, readable by chat members only", async () => {
  const [owner, a, out] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Button Club", "open");
  await joinActive(g.id, a);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  const m = (await one(`select horsegpt.dm_send_buttons($1, 'Saddle for sale', $2::jsonb) id`,
    [t, JSON.stringify([btn("offer", "/marketplace/abc", "Make offer"), btn("open", "/marketplace/abc")])])).id;
  await as("authenticated", a);
  const seen = await rows(`select * from horsegpt.dm_buttons_for($1)`, [[m]]);
  assert(seen.length === 2 && seen[0].label === "Make offer" && seen[1].slot === 2, `buttons wrong ${JSON.stringify(seen)}`);
  await as("authenticated", out);
  assert((await rows(`select * from horsegpt.dm_buttons_for($1)`, [[m]])).length === 0, "outsider saw buttons");
  await mustFail(`select horsegpt.dm_send_buttons($1, 'x', '[]'::jsonb)`, [t], /not found|HG_NOT/i);
});

await check("buttons: outside addresses, double slashes, bad kinds and more than six are refused", async () => {
  const [owner] = [await member()];
  const g = await makeGroup(owner, "Button Club 2", "open");
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  for (const bad of [[btn("open", "https://example.test/x")], [btn("open", "//example.test")], [btn("open", "/a//b")], [btn("hack", "/x")],
    Array.from({ length: 7 }, () => btn("open", "/x"))]) {
    await mustFail(`select horsegpt.dm_send_buttons($1, 'x', $2::jsonb)`, [t, JSON.stringify(bad)], /check constraint|HG_BAD_BUTTONS/);
  }
});

await finish();
