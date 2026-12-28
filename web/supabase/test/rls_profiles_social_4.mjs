// Row-level security tests for profiles and setup, invites, social and safety
// (migration 20261216140000_horsegpt_profiles_social.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_profiles_social_4.mjs
// Part 4 of 4.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, admin } from "./harness/profiles_social-helpers.mjs";

await check("contact opt-out own-only; data export has own data only; login email change is logged and visible to self and admin", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  await db.query(`insert into horsegpt.contact_optouts (all_businesses) values (true)`);
  await db.query(`insert into horsegpt.posts (body) values ('mine')`);
  const ex = (await one(`select horsegpt.my_data_export() x`)).x;
  assert(ex.account.user_id === a && ex.posts.length === 1 && ex.login_email.endsWith("@example.test"), "export wrong");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.contact_optouts`) === 0, "B sees A's opt-out");
  await mustFail(`insert into horsegpt.contact_optouts (user_id) values ($1)`, [a], /permission denied/);
  assert((await one(`select horsegpt.my_data_export() x`)).x.posts.length === 0, "B's export has A's post");
  await asOwner();
  await db.query(`update auth.users set email = 'new-address@example.test' where id = $1`, [a]);
  await as("authenticated", a);
  assert((await db.query(`select * from horsegpt.my_email_changes()`)).rows[0].new_email === "new-address@example.test", "change not logged");
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.my_email_changes()`)).rowCount === 0, "B sees A's email change");
  await mustFail(`select * from horsegpt.admin_email_changes($1)`, [a], /Only an admin/);
  await as("authenticated", boss);
  assert((await db.query(`select * from horsegpt.admin_email_changes($1)`, [a])).rowCount === 1, "admin can't see change");
  await as("anon", null);
  await mustFail(`select horsegpt.my_data_export()`, [], /permission denied/);
});
await check("storage: post media readable only with the post; message media only by the thread's members", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  await as("authenticated", a);
  await db.query(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${a}/ride.jpg`]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${b}/x.jpg`], /row-level security/);
  await db.query(`insert into horsegpt.posts (body, media, audience) values ('ride', array[$1], 'followers')`, [`${a}/ride.jpg`]);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${a}/pic.jpg`]);
  await db.query(`select horsegpt.dm_send($1, 'look', $2)`, [t, JSON.stringify([{ kind: "photo", path: `${t}/${a}/pic.jpg` }])]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${b}/pic.jpg`], /row-level security/);
  await as("authenticated", b);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'post-media'`) === 0, "non-follower sees post media");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'dm-media'`) === 1, "thread member can't see dm media");
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [a]);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'post-media'`) === 1, "follower can't see post media");
  await as("authenticated", c);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'dm-media'`) === 0, "outsider sees dm media");
  await mustFail(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${c}/x.jpg`], /row-level security/);
  await asOwner();
  const pub = await db.query(`select id from storage.buckets where id in ('post-media','dm-media') and public`);
  assert(pub.rowCount === 0, "a bucket is public");
});
await check("signed-out visitors get nothing new except invite_preview and share_open", async () => {
  await as("anon", null);
  for (const t of ["field_privacy", "org_members", "delegates", "follows", "mutes", "page_revisions", "page_claims", "handles",
    "setup_questions", "setup_lists", "setup_answers", "add_later", "setup_progress", "invite_share_links", "outbound_events",
    "notification_prefs", "notifications", "posts", "post_tags", "post_comments", "post_reactions", "contact_optouts"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  for (const t of ["child_riders", "guardian_links", "consent_records", "dm_threads", "dm_members", "dm_messages", "private_notes", "email_changes"]) {
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  }
  for (const f of ["horsegpt.my_feed()", "horsegpt.dm_threads()", "horsegpt.my_children()", "horsegpt.my_share_link()",
    "horsegpt.setup_finish()", "horsegpt.apply_day_one_follows()", "horsegpt.my_connections()", "horsegpt.run_daily_reminders()",
    "horsegpt.service_outbound_batch(1)", "horsegpt.page_search('ab')", "horsegpt.is_connected(gen_random_uuid(), gen_random_uuid())"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await db.query(`select * from horsegpt.invite_preview('nothing-here')`);
  await db.query(`select horsegpt.share_open('nothing-here')`);
});

await finish();
