// RanchWatch: a farm's team sees its devices, reads them and handles alerts; only people who may edit set them up. Gadget keys never leave the database.
import { createHash } from "node:crypto";
import { finish } from "./harness/rls-harness.mjs";
import { add, as, asOwner, assert, check, db, farmPeople, one, ownRules, refused, rows, signedIn, tableRules } from "./harness/land-helpers.mjs";

const SHOWN = "id, owner_id, farm_id";
const device = (p, farm, more = {}) => { const v = { name: "Test tank", kind: "water_tank", low_at: 100, high_at: 900, farm_id: farm, ...more }, k = Object.keys(v);
  return one(`insert into horsegpt.ranchwatch_devices (${k.join(", ")}) values (${k.map((_, i) => `$${i + 1}`).join(", ")}) returning ${SHOWN}`, Object.values(v)); };
const read = (d, value, more = {}) => add("ranchwatch_readings", { device_id: d.id, value, ...more });
const reading = async (p, farm) => read(await device(p, farm), 500);
const alert = async (p, farm) => { const d = await device(p, farm); await read(d, 50); return one("select * from horsegpt.ranchwatch_alerts where device_id = $1", [d.id]); };
const note = async (p, farm) => one("insert into horsegpt.ranchwatch_alerts (owner_id, title, farm_id) values (auth.uid(), 'Test fence down', $1) returning *", [farm]);
const team = ["owner", "editor", "viewer", "money"], open = (d, kind) => rows("select 1 from horsegpt.ranchwatch_alerts where device_id = $1 and kind = $2 and status = 'open'", [d.id, kind]);

await tableRules("ranchwatch_devices", { make: device, change: ["notes", "By the oak"] });
await tableRules("ranchwatch_readings", { make: reading, change: ["note", "x"], edits: [], removes: ["owner", "editor", "money"] });
await tableRules("ranchwatch_alerts", { make: alert, change: ["handled_note", "Filled"], edits: team, removes: ["owner"] });
await tableRules("ranchwatch_alerts", { make: note, change: ["handled_note", "Fixed"], edits: team, removes: ["owner"] });
await ownRules("ranchwatch_alerts", note);

await check("a device can't be saved as someone else's, handed over, or put under a farm the member doesn't help run", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, null);
  await refused("update horsegpt.ranchwatch_devices set owner_id = $2 where id = $1", [d.id, p.stranger], /permission denied/);
  await refused("insert into horsegpt.ranchwatch_devices (name, owner_id) values ('x', $1)", [p.stranger], /permission denied/);
  await signedIn(p.stranger); await refused("insert into horsegpt.ranchwatch_devices (name, farm_id) values ('x', $1)", [p.farm], /HG_NOT_YOURS|row-level security/);
});

await check("a helper who may only look can still write a reading, and it warns the owner; a client or a stranger can't", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, p.farm);
  await signedIn(p.viewer); await read(d, 40);
  const a = await one("select owner_id, farm_id, kind, title from horsegpt.ranchwatch_alerts where device_id = $1", [d.id]);
  assert(a.owner_id === p.owner && a.farm_id === p.farm && a.kind === "low" && a.title === "Test tank is low: 40", JSON.stringify(a));
  for (const who of ["client", "stranger"]) { await signedIn(p[who]); await refused("insert into horsegpt.ranchwatch_readings (device_id, value) values ($1, 1)", [d.id], /row-level security/); }
  await signedIn(p.viewer); await refused("insert into horsegpt.ranchwatch_readings (device_id, value, came_from) values ($1, 1, 'gadget')", [d.id], /row-level security/);
  await asOwner(); assert(await rows("select 1 from horsegpt.notifications where user_id = $1 and kind = 'ranch_alert'", [p.owner]) === 1, "the owner got no notice");
});

await check("an alert opens once, closes when the reading is back, and an old or removed reading doesn't count", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, null, { unit: "gallons" });
  await read(d, 90); await read(d, 80); assert(await open(d, "low") === 1, "one low alert");
  const last = async () => Number((await one("select last_value from horsegpt.ranchwatch_devices where id = $1", [d.id])).last_value);
  await db.query("insert into horsegpt.ranchwatch_readings (device_id, value, read_at) values ($1, 950, now() - interval '2 days')", [d.id]);
  assert(await last() === 80 && await open(d, "high") === 0, "an older reading changed it");
  const r = await one("insert into horsegpt.ranchwatch_readings (device_id, value, read_at) values ($1, 500, now() + interval '1 minute') returning id", [d.id]);
  assert(await open(d, "low") === 0, "still low"); assert(await last() === 500, "last");
  await db.query("delete from horsegpt.ranchwatch_readings where id = $1", [r.id]); assert([80, 90].includes(await last()), `back to ${await last()}`);
  const g = await device(p, null, { name: "Test gate", kind: "gate", low_at: null, high_at: null, state_wanted: "shut" });
  await add("ranchwatch_readings", { device_id: g.id, state: "open" }); assert(await open(g, "state") === 1, "an open gate");
  await add("ranchwatch_readings", { device_id: g.id, state: "shut" }); assert(await open(g, "state") === 0, "a shut gate");
});

await check("a device that goes quiet is told about once, for everyone on the farm, and again only after it speaks", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, p.farm, { quiet_hours: 2 });
  await db.query("insert into horsegpt.ranchwatch_readings (device_id, value, read_at) values ($1, 500, now() - interval '3 hours')", [d.id]);
  await signedIn(p.stranger); assert((await one("select horsegpt.ranch_quiet_check() as n")).n === 0, "a stranger found it");
  await signedIn(p.viewer); assert((await one("select horsegpt.ranch_quiet_check() as n")).n === 1, "not found");
  const a = await one("select id from horsegpt.ranchwatch_alerts where device_id = $1 and kind = 'quiet'", [d.id]);
  await db.query("select horsegpt.ranch_alert_handle($1, 'New battery')", [a.id]);
  assert((await one("select horsegpt.ranch_quiet_check() as n")).n === 0 && await open(d, "quiet") === 0, "it came straight back");
});

await check("an alert is handled or handed over by the farm's team only, and only to someone on it", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const a = await alert(p, p.farm), mine = await alert(p, null);
  for (const who of ["client", "stranger"]) { await signedIn(p[who]);
    await refused("select horsegpt.ranch_alert_handle($1, '')", [a.id], /HG_NOT_FOUND/); await refused("select horsegpt.ranch_alert_give($1, $2)", [a.id, p[who]], /HG_NOT_FOUND/); }
  await signedIn(p.viewer);
  await refused("select horsegpt.ranch_alert_give($1, $2)", [a.id, p.client], /HG_NOT_YOURS/); await refused("select horsegpt.ranch_alert_give($1, $2)", [a.id, p.stranger], /HG_NOT_YOURS/);
  await db.query("select horsegpt.ranch_alert_give($1, $2)", [a.id, p.editor]);
  await signedIn(p.owner); await refused("select horsegpt.ranch_alert_give($1, $2)", [mine.id, p.editor], /HG_NOT_YOURS/);
  await signedIn(p.editor); await db.query("select horsegpt.ranch_alert_handle($1, '  Filled it ')", [a.id]);
  const x = await one("select status, handled_by, handled_note, assigned_to from horsegpt.ranchwatch_alerts where id = $1", [a.id]);
  assert(x.status === "acked" && x.handled_by === p.editor && x.handled_note === "Filled it" && x.assigned_to === p.editor, JSON.stringify(x));
  await refused("select horsegpt.ranch_alert_handle($1, '')", [a.id], /HG_NOT_FOUND/);
  await as("anon", null); await refused("select horsegpt.ranch_alert_handle($1, '')", [a.id], /permission denied/);
});

await check("a device taken off a farm takes its alerts out of the team's sight, and an alert can't be moved to another farm", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, p.farm); await read(d, 1);
  await signedIn(p.viewer); assert(await open(d, "low") === 1, "the team sees it");
  await db.query("update horsegpt.ranchwatch_alerts set farm_id = null where device_id = $1", [d.id]); assert(await open(d, "low") === 1, "a helper took it off the farm");
  await signedIn(p.owner); await db.query("update horsegpt.ranchwatch_devices set farm_id = null where id = $1", [d.id]); assert(await open(d, "low") === 1, "the owner lost it");
  await signedIn(p.viewer); assert(await open(d, "low") === 0, "the team still sees it");
});

await check("a gadget key: only the owner's side sets it, nobody reads it, and it works only while the switch is on", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, p.farm), hash = createHash("sha256").update("test key").digest("hex");
  await signedIn(p.editor); await refused("select horsegpt.ranch_gadget_key($1, $2)", [d.id, hash], /HG_NOT_FOUND/);
  await signedIn(p.owner); await refused("select horsegpt.ranch_gadget_key($1, 'plain words')", [d.id], /HG_BAD_VALUE/); await db.query("select horsegpt.ranch_gadget_key($1, $2)", [d.id, hash]);
  await refused("select key_hash from horsegpt.ranchwatch_devices", [], /permission denied/); await refused("update horsegpt.ranchwatch_devices set key_hash = 'x' where id = $1", [d.id], /permission denied/);
  await refused("select horsegpt.ranch_gadget_post($1, 5, null)", [hash], /permission denied/);
  const post = async (h, v) => { await as("service_role", null); const r = (await one("select horsegpt.ranch_gadget_post($1, $2, null) as r", [h, v])).r; await asOwner(); return r; };
  await asOwner(); assert(await post(hash, 5) === "off", "it is off to start");
  await db.query("update horsegpt.feature_flags set enabled = true where key = 'ranch_gadget_posts'"); assert(await post("0".repeat(64), 5) === "no_key", "a wrong key");
  assert(await post(hash, 5) === "saved" && await open(d, "low") === 1, "saved with an alert");
  await db.query("update horsegpt.system_settings set value = '2' where key = 'ranchwatch_gadget_per_hour'"); assert(await post(hash, 6) === "saved" && await post(hash, 7) === "slow_down", "the hourly limit");
  await signedIn(p.owner); await db.query("select horsegpt.ranch_gadget_key($1, null)", [d.id]); assert(await post(hash, 5) === "no_key", "a key that was turned off");
});

await check("a reading dated ahead is refused, so a true low one after it still warns; a clock a little fast is fine", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, null), at = "insert into horsegpt.ranchwatch_readings (device_id, value, read_at) values ($1, 500, now() + $2::interval)";
  for (const ahead of ["20 hours", "10 minutes"]) await refused(at, [d.id, ahead], /check constraint/);
  await db.query(at, [d.id, "-1 minute"]); await read(d, 50); assert(await open(d, "low") === 1, "the low reading didn't warn");
});

await check("the timed job tells the owner about a quiet device once, only while its switch is on, and only the server can run it", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const d = await device(p, null, { quiet_hours: 2 }), fine = await device(p, null, { quiet_hours: 9 }), never = await device(p, null);
  for (const x of [d, fine, never]) await db.query("insert into horsegpt.ranchwatch_readings (device_id, value, read_at) values ($1, 500, now() - interval '3 hours')", [x.id]);
  await refused("select horsegpt.ranch_quiet_run()", [], /permission denied/);
  const run = async () => { await as("service_role", null); const { n } = await one("select horsegpt.ranch_quiet_run() as n"); await asOwner(); return n; }, told = async () => rows("select 1 from horsegpt.notifications where user_id = $1 and kind = 'ranch_alert'", [p.owner]);
  assert(await run() === 0 && await told() === 0, "it ran while off"); await db.query("update horsegpt.feature_flags set enabled = true where key = 'ranch_quiet_timer'");
  assert(await run() === 1 && await told() === 1 && await open(d, "quiet") === 1, "the owner wasn't told"); assert(await run() === 0 && await told() === 1, "told twice");
  await signedIn(p.owner); assert((await one("select horsegpt.ranch_quiet_check() as n")).n === 0, "the page told them again"); await read(d, 500); assert(await open(d, "quiet") === 0, "still quiet after a reading");
});
await finish();
