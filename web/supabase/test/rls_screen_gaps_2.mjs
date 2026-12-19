// Screen gaps (20261216230000): row-level security and function tests, run AS the signed-in role ("authenticated"
// with a JWT subject) and as anon. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_screen_gaps_2.mjs
// Part 2 of 2.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { expect, one, rows, n, member, admin, horse, event, tie } from "./harness/screen_gaps-helpers.mjs";

await check("ownership: shares add to 100; all say yes; 7-day cool-down; owner only", async () => {
  const o = await member(); const b = await member(); const x = await member();
  const h = await horse(o);
  await as("authenticated", o);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 30 }])], /HG_SHARES_100/);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: b, share_pct: 100 }])], /HG_OWNER_STAYS/);
  const ch = (await one(`select horsegpt.ownership_change_propose($1, $2) id`, [h, JSON.stringify([{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 40 }])])).id;
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 100 }])], /duplicate key|unique/);
  await as("authenticated", x);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: x, share_pct: 100 }])], /HG_OWNER_ONLY/);
  await mustFail(`select horsegpt.ownership_change_answer($1, true)`, [ch], /HG_NOT_PENDING/);
  expect(await n(`select count(*) n from horsegpt.ownership_changes where id = $1`, [ch]) === 0, "stranger sees change");
  expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1`, [ch]) === 0, "stranger sees lines");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1`, [ch]) === 2, "party sees lines");
  expect((await one(`select horsegpt.ownership_change_answer($1, true) s`, [ch])).s === "done", "done");
  const shares = Object.fromEntries((await rows(`select party_user_id, role, share_pct from horsegpt.animal_ties where animal_id = $1 and status = 'active'`, [h]))
    .map((t) => [t.party_user_id, `${t.role}:${Number(t.share_pct)}`]));
  expect(shares[o] === "owner:60" && shares[b] === "co_owner:40", JSON.stringify(shares));
  await as("authenticated", o);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, joint_no_split: true }, { user_id: b, joint_no_split: true }])], /HG_COOL_DOWN/);
});
await check("dispute freezes the horse's people; lien blocks a sale; leases add a lessee line", async () => {
  const o = await member(); const b = await member(); const l = await member(); const x = await member(); const ad = await admin();
  const h = await horse(o);
  await tie(o, h, "trainer", b);
  await as("authenticated", x);
  await mustFail(`select horsegpt.people_dispute_open($1, 'not mine')`, [h], /HG_NOT_ALLOWED/);
  await as("authenticated", b);
  const d = (await one(`select horsegpt.people_dispute_open($1, 'Ownership is wrong') id`, [h])).id;
  await as("authenticated", o);
  await mustFail(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample')`, [h], /HG_FROZEN/);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 100 }])], /HG_FROZEN/);
  await mustFail(`select horsegpt.admin_dispute_settle($1, 'staff')`, [d], /Only an admin/);
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_dispute_settle($1, 'staff')`, [d]);
  await as("authenticated", o);
  await db.query(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample')`, [h]);
  await db.query(`insert into horsegpt.animal_liens (animal_id, holder_name, amount_cents) values ($1, 'Sample Boarding', 50000)`, [h]);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2, 'sale')`, [h, JSON.stringify([{ user_id: o, share_pct: 50 }, { user_id: b, share_pct: 50 }])], /HG_LIEN/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.animal_liens where animal_id = $1`, [h]) === 0, "stranger sees lien");
  await mustFail(`insert into horsegpt.animal_liens (animal_id, holder_name) values ($1, 'Fake')`, [h], /row-level security/);
  // lease
  await as("authenticated", o);
  const lease = (await one(`select horsegpt.lease_offer($1, $2, null, 'show', current_date, null, 'NBHA') id`, [h, l])).id;
  await as("authenticated", x);
  await mustFail(`select horsegpt.lease_respond($1, true)`, [lease], /HG_NOT_PENDING/);
  expect(await n(`select count(*) n from horsegpt.animal_leases where id = $1`, [lease]) === 0, "stranger sees lease");
  await as("authenticated", l);
  expect((await one(`select horsegpt.lease_respond($1, true) s`, [lease])).s === "active", "accepted");
  expect(await n(`select count(*) n from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'lessee' and status = 'active'`, [h, l]) === 1, "lessee line");
  await db.query(`select horsegpt.lease_end($1)`, [lease]);
  expect(await n(`select count(*) n from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and status = 'active'`, [h, l]) === 0, "line ended");
});
// ---------------------------------------------------------------------------
await check("messages: first message from a stranger lands in Requests; accept moves it; last_from_me and read receipts", async () => {
  const a = await member(); const b = await member(); const x = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) id`, [b])).id;
  await db.query(`select horsegpt.dm_send($1, 'Hi, is your mare for sale?')`, [t]);
  const mine = (await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t);
  expect(mine && mine.last_from_me === true && mine.other_read_at === null, JSON.stringify(mine));
  await as("authenticated", b);
  expect(!(await rows(`select * from horsegpt.dm_inbox()`)).some((r) => r.thread_id === t), "not in b's main inbox");
  expect((await rows(`select * from horsegpt.dm_requests()`)).some((r) => r.thread_id === t), "in b's requests");
  await as("authenticated", x);
  await mustFail(`select horsegpt.dm_answer_request($1, true)`, [t], /HG_NOT_FOUND/);
  expect((await one(`select horsegpt.dm_thread_seen($1) s`, [t])).s === null, "stranger read receipt");
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_answer_request($1, true)`, [t]);
  await db.query(`select horsegpt.dm_mark_read($1)`, [t]);
  const binbox = (await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t);
  expect(binbox && binbox.last_from_me === false && binbox.state === "accepted", "b main inbox");
  await as("authenticated", a);
  expect((await one(`select horsegpt.dm_thread_seen($1) s`, [t])).s !== null, "a sees b read it");
  expect((await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t).other_read_at !== null, "inbox read receipt");
  // someone b follows goes straight to the inbox
  const c = await member();
  await as("authenticated", b);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [c]);
  await as("authenticated", c);
  const t2 = (await one(`select horsegpt.dm_open($1) id`, [b])).id;
  await as("authenticated", b);
  expect((await rows(`select * from horsegpt.dm_inbox()`)).some((r) => r.thread_id === t2), "followed sender in main inbox");
});
await check("posts: only-me audience, helpful / well-done reactions, event tags", async () => {
  const a = await member(); const b = await member();
  const ev = await event(a);
  await as("authenticated", a);
  const p = (await one(`insert into horsegpt.posts (body, audience) values ('Just for me', 'only_me') returning id`)).id;
  const pub = (await one(`insert into horsegpt.posts (body) values ('Great run today') returning id`)).id;
  await db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'event', $2)`, [pub, ev.event]);
  await mustFail(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'event', gen_random_uuid())`, [pub], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.posts where id = $1`, [p]) === 1, "author sees own only-me post");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.posts where id = $1`, [p]) === 0, "b sees only-me post");
  await mustFail(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'helpful')`, [p], /row-level security/);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'well_done')`, [pub]);
  await db.query(`update horsegpt.post_reactions set kind = 'helpful' where post_id = $1`, [pub]);
  await mustFail(`update horsegpt.post_reactions set kind = 'nope' where post_id = $1`, [pub], /check constraint/);
  expect(await n(`select count(*) n from horsegpt.post_tags where post_id = $1 and tag_kind = 'event'`, [pub]) === 1, "event tag visible");
});
// ---------------------------------------------------------------------------
await check("support: chat topic, my reports, admin ticket status, admin member search with paging and invite counts", async () => {
  const a = await member(); const b = await member(); const ad = await admin();
  await as("authenticated", a);
  const tk = (await one(`select * from horsegpt.support_ticket_create('chat', 'Chat answer was wrong', 'It said the wrong sire')`)).id;
  const h = await horse(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('animal', $1, 'fake')`, [h]);
  expect((await rows(`select * from horsegpt.my_reports()`)).length === 1, "my report");
  await mustFail(`select horsegpt.admin_set_ticket_status($1, 'closed')`, [tk], /Only an admin/);
  await mustFail(`select * from horsegpt.admin_find_members('a')`, [], /Only an admin/);
  await as("authenticated", b);
  expect((await rows(`select * from horsegpt.my_reports()`)).length === 0, "b sees a's report");
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_set_ticket_status($1, 'waiting', 'Asked the member for a screenshot')`, [tk]);
  await asOwner();
  const t = await one(`select status, (select count(*)::int from horsegpt.support_messages m where m.ticket_id = $1 and m.internal) internal
    from horsegpt.support_tickets where id = $1`, [tk]);
  expect(t.status === "waiting" && t.internal === 1, JSON.stringify(t));
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true), set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set invited_by = $1, status = 'frozen' where user_id = $2`, [a, b]);
  await as("authenticated", ad);
  const fr = await rows(`select * from horsegpt.admin_find_members(null, 'frozen', 50, 0)`);
  expect(fr.length === 1 && fr[0].user_id === b && fr[0].invited_by === a && fr[0].invited_by_name === "Sample Rider"
    && fr[0].reports_against === 1 && Number(fr[0].total_count) === 1, JSON.stringify(fr));
  const p1 = await rows(`select * from horsegpt.admin_find_members(null, null, 2, 0)`);
  const p2 = await rows(`select * from horsegpt.admin_find_members(null, null, 2, 2)`);
  expect(p1.length === 2 && p2.length >= 1 && p1[0].user_id !== p2[0].user_id && Number(p1[0].total_count) >= 3, "paging");
  expect((await rows(`select * from horsegpt.admin_find_members('x')`)) !== null, "one-argument call still works");
  await mustFail(`select * from horsegpt.admin_find_members(null, 'gone')`, [], /Unknown status/);
});

await finish();
