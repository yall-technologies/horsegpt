// Messages M16 / W31 (20261219130000_horsegpt_messages_inbox_plus.sql): Spam folder (out of my lists, no alerts, Not
// spam brings it back), filters and my folders, page tools for the team only (keyword reply, away once a day), and
// the page assistant's waiting list (service only, stops once a person answers).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_inbox_plus.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, page } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const alerts = async (u) => { await asOwner(); return Number((await one(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'new_message'`, [u])).n); };
const ids = async (sql, params = []) => (await rows(sql, params)).map((r) => r.thread_id);

await check("spam: leaves my lists, stops alerts, Not spam brings it back; filters and folders", async () => {
  const [a, b] = [await member(), await member()];
  await as("authenticated", b);
  const t = (await one(`select horsegpt.dm_open($1) t`, [a])).t;
  await db.query(`select horsegpt.dm_send($1, 'Farrier comes Tuesday')`, [t]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_members set state = 'accepted' where thread_id = $1`, [t]);
  await as("authenticated", a);
  assert((await ids(`select * from horsegpt.dm_inbox_view('all', 'unanswered', null)`)).includes(t), "unanswered missing");
  const f = (await one(`select horsegpt.dm_folder_save(null, 'Vet', 'farrier') id`)).id;
  assert((await ids(`select * from horsegpt.dm_inbox_view('all', null, $1)`, [f])).includes(t), "keyword folder missing");
  await db.query(`select horsegpt.dm_spam_set($1, true)`, [t]);
  assert(!(await ids(`select * from horsegpt.dm_inbox_ex('chats')`)).includes(t), "spam still in chats");
  assert((await ids(`select * from horsegpt.dm_inbox_view('spam', null, null)`)).includes(t), "spam folder missing");
  const before = await alerts(a);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_send($1, 'Hello again')`, [t]);
  assert((await alerts(a)) === before, "spam chat still alerts");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_spam_set($1, false)`, [t]);
  assert((await ids(`select * from horsegpt.dm_inbox_ex('chats')`)).includes(t), "not spam didn't come back");
  await as("authenticated", b);
  await mustFail(`select horsegpt.dm_folder_put($1, $2, true)`, [f, t], /HG_NOT_FOUND/);
});

await check("page tools: team only; keyword reply answers at once; away goes once a day", async () => {
  const [owner, customer, outsider] = [await member(), await member(), await member()];
  const pid = await page(owner);
  await as("authenticated", outsider);
  await mustFail(`select horsegpt.page_tool_set($1, 'away', '{"on": true, "body": "x"}')`, [pid], /HG_NOT_TEAM/);
  await as("authenticated", owner);
  const r = (await one(`select horsegpt.page_tool_set($1, 'reply_save', $2::jsonb) id`, [pid, JSON.stringify({ title: "Prices", body: "Lessons are listed on our page.", shortcut: "price" })])).id;
  await db.query(`select horsegpt.page_tool_set($1, 'keyword_save', $2::jsonb)`, [pid, JSON.stringify({ keyword: "Price", reply_id: r })]);
  await db.query(`select horsegpt.page_tool_set($1, 'away', '{"on": true, "body": "Out riding, back by five."}')`, [pid]);
  await as("authenticated", customer);
  const t = (await one(`select horsegpt.dm_page_inbox_open($1) t`, [pid])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'What is the price?')`, [t]);
  await db.query(`select horsegpt.dm_send_ex($1, 'Hello')`, [t]);
  await db.query(`select horsegpt.dm_send_ex($1, 'Anyone there')`, [t]);
  await asOwner();
  const auto = await rows(`select body, card->>'by' by from horsegpt_lockbox.dm_messages where thread_id = $1 and card->>'kind' = 'auto' order by created_at`, [t]);
  // Same transaction, same created_at: compare as a set (one keyword reply, one away reply that day).
  const kinds = auto.map((a) => a.by).sort();
  assert(kinds.length === 2 && kinds[0] === "away" && kinds[1] === "keyword", `auto replies wrong ${JSON.stringify(auto)}`);
  await as("authenticated", owner);
  const tools = (await one(`select horsegpt.page_tools_get($1) j`, [pid])).j;
  assert(tools.replies.length === 1 && tools.keywords[0].keyword === "price" && tools.away.on === true, `tools wrong ${JSON.stringify(tools)}`);
});

await check("assistant: waiting list is service-only and empties once a person answers", async () => {
  const [owner, customer] = [await member(), await member()];
  const pid = await page(owner);
  await as("authenticated", owner);
  await db.query(`select horsegpt.page_tool_set($1, 'assistant', '{"on": true}')`, [pid]);
  await as("authenticated", customer);
  const t = (await one(`select horsegpt.dm_page_inbox_open($1) t`, [pid])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'Do you board horses?')`, [t]);
  await mustFail(`select * from horsegpt.dm_assistant_pending()`, [], /permission denied/);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '0'::jsonb where key = 'messages_page_assistant_wait_seconds'`);
  await db.query(`update horsegpt_lockbox.dm_threads set last_message_at = now() - interval '1 minute' where id = $1`, [t]);
  await as("service_role", null);
  assert((await ids(`select * from horsegpt.dm_assistant_pending()`)).includes(t), "not pending");
  await db.query(`select horsegpt.dm_assistant_post($1, 'We do board. A person will follow up.')`, [t]);
  assert(!(await ids(`select * from horsegpt.dm_assistant_pending()`)).includes(t), "still pending after answer");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '120'::jsonb where key = 'messages_page_assistant_wait_seconds'`);
});

await finish();
