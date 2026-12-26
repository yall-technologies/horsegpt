// Phone alerts: who can turn them on, what gets queued, the wake-up call, and what the sender may do.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, bid, count, lot, member, one, rows } from "./harness/wave4-helpers.mjs";

const P256 = "B".repeat(87);
const AUTH = "a".repeat(22);
const address = (n) => `https://fcm.googleapis.com/fcm/send/${n}`;
const turnOn = async (uid, url, label = "Android phone") => {
  await as("authenticated", uid);
  return (await one(`select horsegpt.push_device_save($1, $2, $3, $4) id`, [url, P256, AUTH, label])).id;
};
const alertsOn = () => db.query(`update horsegpt.system_settings set value = '"on"' where key = 'phone_alerts'`);
const queued = async () => { await asOwner(); return rows(`select d.user_id, n.title, q.tries from horsegpt_lockbox.push_queue q
  join horsegpt.push_devices d on d.id = q.device_id join horsegpt.notifications n on n.id = q.notification_id`); };
const notice = async (uid, category = "messages", title = "Hello") => {
  await asOwner();
  return (await one(`select horsegpt.notify($1, $2, 'test_note', $3, 'Body', '/today') id`, [uid, category, title])).id;
};
const claim = async (n = 50) => { await as("service_role"); return rows(`select * from horsegpt.svc_push_claim($1)`, [n]); };
// Stands in for the hosted database's caller, and keeps what it was asked to call.

await check("phone alerts start off: a member with a phone on file gets nothing queued until Admin turns them on", async () => {
  const uid = await member();
  await turnOn(uid, address("early"));
  await notice(uid);
  assert((await queued()).length === 0 && (await claim()).length === 0, "nothing queued or handed out while off");
  await asOwner();
  assert((await one(`select value #>> '{}' v from horsegpt.system_settings where key = 'phone_alerts'`)).v === "off", "starts off");
  await alertsOn();
  await notice(uid);
  assert((await queued()).length === 1, "queued once on");
});

await check("a real outbid reaches the outbid member's phones and nobody else's", async () => {
  await alertsOn();
  const [host, ann, bob] = [await member(), await member(), await member()];
  await turnOn(ann, address("ann-1")); await turnOn(ann, address("ann-2"), "Mac"); await turnOn(bob, address("bob"));
  const l = await lot(host);
  await bid(ann, l.lot, 100000);
  await bid(bob, l.lot, 120000);
  const q = await queued();
  assert(q.length === 2 && q.every((r) => r.user_id === ann && r.title === "You were outbid"), JSON.stringify(q));
  const due = await claim();
  assert(due.length === 2 && due[0].title === "You were outbid" && due[0].link.startsWith("/auctions/"), JSON.stringify(due[0]));
});

await check("nothing is queued with no phone on, the kind turned off, or alerts off in Admin", async () => {
  await alertsOn();
  const uid = await member();
  await notice(uid);
  assert((await queued()).length === 0, "no phone");
  await turnOn(uid, address("one"));
  await db.query(`insert into horsegpt.notification_prefs (category, in_app, email, push) values ('messages', true, false, false)`);
  await notice(uid); await notice(uid, "comments");
  assert((await queued()).length === 1, "only the kind still on");
  await db.query(`update horsegpt.system_settings set value = '"off"' where key = 'phone_alerts'`);
  await notice(uid, "comments");
  assert((await queued()).length === 1 && (await claim()).length === 0, "off in Admin stops queueing and sending");
});

await check("only a phone maker's own address can be saved", async () => {
  await alertsOn();
  await as("authenticated", await member());
  for (const url of ["https://evil.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com@evil.example/x",
    "https://evil.example/fcm.googleapis.com/", "https://evilpush.apple.com/x", "https://169.254.169.254/", "https://fcm.googleapis.com:8443/x"]) {
    await mustFail(`select horsegpt.push_device_save($1, $2, $3, 'x')`, [url, P256, AUTH], /check constraint/);
  }
  for (const url of [address("ok"), "https://web.push.apple.com/abc", "https://wns2-by3p.notify.windows.com/w/?token=a", "https://updates.push.services.mozilla.com/wpush/v2/a"]) {
    await one(`select horsegpt.push_device_save($1, $2, $3, 'x')`, [url, P256, AUTH]);
  }
});

await check("members see only their own phones, never the address or keys, and signed-out people get nothing", async () => {
  await alertsOn();
  const [a, b] = [await member(), await member()];
  await turnOn(a, address("a"));
  assert(await count(`select count(*) n from horsegpt.push_devices`) === 1, "own phone");
  for (const col of ["endpoint", "p256dh", "auth"]) await mustFail(`select ${col} from horsegpt.push_devices`, [], /permission denied/);
  await mustFail(`insert into horsegpt.push_devices (user_id, endpoint, p256dh, auth, label) values ($1, $2, $3, $4, 'x')`, [a, address("z"), P256, AUTH], /permission denied/);
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.push_devices`) === 0, "not someone else's");
  await one(`select horsegpt.push_device_remove($1)`, [address("a")]);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.push_devices`) === 1, "can't remove someone else's");
  await as("anon");
  await mustFail(`select horsegpt.push_device_save($1, $2, $3, 'x')`, [address("n"), P256, AUTH], /permission denied/);
});

await check("the most phones per member is an Admin setting", async () => {
  await alertsOn();
  const a = await member();
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'phone_alert_devices_max'`);
  await turnOn(a, address("m1"));
  await mustFail(`select horsegpt.push_device_save($1, $2, $3, 'x')`, [address("m2"), P256, AUTH], /HG_TOO_MANY/);
});

await check("a phone that changes hands stops getting the first member's alerts", async () => {
  await alertsOn();
  const [a, b] = [await member(), await member()];
  await turnOn(a, address("shared"));
  await notice(a, "messages", "Private to A");
  await turnOn(b, address("shared"));
  assert((await claim()).length === 0, "what was waiting for A is gone");
  await notice(a); await notice(b, "messages", "For B");
  const due = await claim();
  assert(due.length === 1 && due[0].title === "For B", "only B now");
});

await check("an alert is handed out once, tried again later, and given up after the Admin time", async () => {
  await alertsOn();
  const uid = await member();
  await turnOn(uid, address("r"));
  await notice(uid);
  assert((await claim()).length === 1 && (await claim()).length === 0, "not twice");
  await asOwner();
  await db.query(`update horsegpt_lockbox.push_queue set next_at = now() - interval '1 second'`);
  assert((await claim()).length === 1, "again when due");
  await asOwner();
  await db.query(`update horsegpt_lockbox.push_queue set created_at = now() - interval '61 minutes'`);
  assert((await claim()).length === 0, "given up");
  await asOwner();
  assert((await queued()).length === 0, "and let go");
  const n = await notice(uid);
  await db.query(`update horsegpt.notifications set read_at = now() where id = $1`, [n]);
  assert((await claim()).length === 0, "already read in the app: no alert");
});

await check("results: sent clears it, gone forgets the phone", async () => {
  await alertsOn();
  const uid = await member();
  await turnOn(uid, address("g"));
  await notice(uid);
  let [p] = await claim();
  await db.query(`select horsegpt.svc_push_result($1, 'sent')`, [p.id]);
  assert((await queued()).length === 0 && await count(`select count(*) n from horsegpt.push_devices where last_sent_at is not null`) === 1, "sent");
  await notice(uid);
  [p] = await claim();
  await db.query(`select horsegpt.svc_push_result($1, 'gone')`, [p.id]);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.push_devices`) === 0, "phone forgotten");
});

await check("the first signing keys are kept for good, and members can't reach keys, the queue or the sender's doors", async () => {
  await alertsOn();
  await as("service_role");
  assert((await rows(`select * from horsegpt.svc_push_keys()`)).length === 0, "none yet");
  assert((await one(`select * from horsegpt.svc_push_keys('pub1', 'priv1')`)).public_key === "pub1", "saved");
  assert((await one(`select * from horsegpt.svc_push_keys('pub2', 'priv2')`)).public_key === "pub1", "never replaced");
  await as("authenticated", await member());
  for (const sql of [`select * from horsegpt.svc_push_keys()`, `select * from horsegpt.svc_push_claim(1)`, 
    `select * from horsegpt_lockbox.push_keys`, `select * from horsegpt_lockbox.push_queue`]) await mustFail(sql, [], /permission denied/);
});

await finish();
