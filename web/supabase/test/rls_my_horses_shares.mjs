// My Horses E2 / W6 (20261219141000_horsegpt_my_horses_shares.sql): one home for ownership. Owner ties copy across
// while the switch is off; a three-way split lands in one save once every named owner says yes; totals other than
// 100 are refused; an LLC chain works out real shares; loops and over-long chains are refused; only owners ask.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_shares.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, page } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function horse(owner) {
  await as("authenticated", owner);
  return (await one(`insert into horsegpt.animals (name) values ('Test Share Horse') returning id`)).id;
}
const shares = async (who, kind, id) => { await as("authenticated", who); return (await one(`select horsegpt.shares_for($1, $2) j`, [kind, id])).j; };
const req = (kind, id, lines) => one(`select horsegpt.shares_request($1, $2, $3::jsonb) id`, [kind, id, JSON.stringify(lines)]);

await check("a new horse's owner tie becomes a 100% owner row; strangers can read owners but can't ask", async () => {
  const [a, b] = [await member(), await member()];
  const h = await horse(a);
  const s = await shares(b, "horse", h);
  assert(s.owners.length === 1 && Number(s.owners[0].percent) === 100 && s.owners[0].kind === "member", JSON.stringify(s));
  await mustFail(`select horsegpt.shares_request('horse', $1, '[{"kind":"person","name":"Test Person","percent":100}]'::jsonb)`, [h], /HG_NOT_OWNER/);
  await mustFail(`insert into horsegpt.ownership_shares (owned_kind, owned_id, holder_kind, holder_name, percent) values ('horse', $1, 'person', 'X', 100)`, [h], /permission denied|row-level/);
});

await check("three-way split: refused unless it adds to 100; waits for each named member; lands in one step", async () => {
  const [a, b] = [await member(), await member()];
  const h = await horse(a);
  await as("authenticated", a);
  await mustFail(`select horsegpt.shares_request('horse', $1, $2::jsonb)`,
    [h, JSON.stringify([{ kind: "member", id: a, percent: 50 }, { kind: "member", id: b, percent: 30 }])], /HG_SHARES_TOTAL/);
  const c = (await req("horse", h, [{ kind: "member", id: a, percent: 50 }, { kind: "member", id: b, percent: 30 }, { kind: "person", name: "Test Partner", percent: 20 }])).id;
  assert((await shares(a, "horse", h)).owners.length === 1, "applied before b said yes");
  await as("authenticated", b);
  assert((await one(`select horsegpt.shares_sign($1, true) s`, [c])).s === "done", "b's yes didn't finish it");
  const s = await shares(a, "horse", h);
  assert(s.owners.length === 3 && s.owners.reduce((n, o) => n + Number(o.percent), 0) === 100, JSON.stringify(s.owners));
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.my_horses_events where ref_id = $1 and kind = 'horse.ownership_changed'`, [h])).n === 1, "no event");
});

await check("LLC chain: 40% of a page that owns 50% is a 20% real share", async () => {
  const [a, b] = [await member(), await member()];
  const llc = await page(a, "business");
  await as("authenticated", a);
  await req("page", llc, [{ kind: "member", id: a, percent: 40 }, { kind: "person", name: "Test Investor", percent: 60 }]);
  const h = await horse(b);
  await as("authenticated", b);
  const c = (await req("horse", h, [{ kind: "member", id: b, percent: 50 }, { kind: "page", id: llc, percent: 50 }])).id;
  await as("authenticated", a);
  await db.query(`select horsegpt.shares_sign($1, true)`, [c]);
  const real = (await shares(b, "horse", h)).real;
  const mine = real.filter((r) => r.kind === "member").map((r) => Number(r.percent)).sort((x, y) => x - y);
  assert(JSON.stringify(mine) === JSON.stringify([20, 50]) && real.some((r) => r.kind === "person" && Number(r.percent) === 30), JSON.stringify(real));
});

await check("loops and chains longer than the setting are refused", async () => {
  const a = await member();
  const p = [];
  for (let i = 0; i < 6; i += 1) p.push(await page(a, "business"));
  await as("authenticated", a);
  await req("page", p[1], [{ kind: "page", id: p[0], percent: 100 }]);
  await mustFail(`select horsegpt.shares_request('page', $1, $2::jsonb)`, [p[0], JSON.stringify([{ kind: "page", id: p[1], percent: 100 }])], /HG_SHARES_LOOP/);
  await req("page", p[2], [{ kind: "page", id: p[1], percent: 100 }]);
  await req("page", p[3], [{ kind: "page", id: p[2], percent: 100 }]);
  const h = await horse(a);
  await as("authenticated", a);
  await req("horse", h, [{ kind: "page", id: p[3], percent: 100 }]);
  await mustFail(`select horsegpt.shares_request('page', $1, $2::jsonb)`, [p[0], JSON.stringify([{ kind: "page", id: p[4], percent: 100 }])], /HG_SHARES_CHAIN/);
});

await finish();
