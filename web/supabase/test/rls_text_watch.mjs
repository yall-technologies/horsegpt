// Texts that never arrive are counted, and admins are told once a day when too many fail (SAAS-190).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_text_watch.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, rid } from "./harness/billing_admin-helpers.mjs";

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const say = async (ref, outcome, error = null) => { await asService(); return (await one(`select horsegpt.svc_text_outcome($1, $2, $3) k`, [ref, outcome, error])).k; };
const start = async () => {
  await asOwner();
  await db.query(`delete from horsegpt_lockbox.text_outcomes`);
  await db.query(`delete from horsegpt.admin_alerts where period_key like 'text_failed:%'`);
};
const many = async (n, outcome) => { for (let i = 0; i < n; i++) await say(rid("SM"), outcome); };
const health = async (by) => { await as("authenticated", by); return (await one(`select horsegpt.admin_text_health() h`)).h; };

await check("2 failed in 100 is quiet, the third tells every admin once", async () => {
  await start();
  const boss = await admin();
  await many(98, "delivered");
  eq([await say(rid("SM"), "failed", 30007), await say(rid("SM"), "failed", 30034)], ["saved", "saved"], "at 2 percent");
  eq(await say(rid("SM"), "failed", 30007), "alerted", "above 2 percent");
  eq(await say(rid("SM"), "failed", 30007), "saved", "same day");
  await asOwner();
  eq(await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'text_failed'`, [boss]), { n: 1 }, "notices");
  const h = await health(boss);
  eq([h.delivered, h.failed, h.over_limit, h.reasons], [98, 4, true, [{ code: 30007, texts: 3 }, { code: 30034, texts: 1 }]], "screen");
});

await check("too few texts never set it off, and a changed setting is used at once", async () => {
  await start();
  await many(18, "delivered");
  eq(await say(rid("SM"), "failed", 30003), "saved", "19 texts");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '5' where key = 'text_fail_min_count'`);
  eq(await say(rid("SM"), "failed", 30003), "alerted", "needs only 5 now");
});

await check("a late or repeated report never reopens a finished text", async () => {
  await start();
  const ref = rid("SM");
  await say(ref, "sending"); await say(ref, "failed", 30008); await say(ref, "sending"); await say(ref, "failed");
  await asOwner();
  eq(await one(`select count(*)::int n, min(outcome) o, min(error_code) e from horsegpt_lockbox.text_outcomes`), { n: 1, o: "failed", e: 30008 }, "row");
});

await check("texts from before the watched hours don't count", async () => {
  await start();
  const boss = await admin();
  await say(rid("SM"), "failed", 30007);
  await asOwner();
  await db.query(`update horsegpt_lockbox.text_outcomes set updated_at = now() - interval '25 hours'`);
  const h = await health(boss);
  eq([h.failed, h.ever, h.reasons], [0, true, []], "old text");
});

await check("members can't read it, write it or see the table", async () => {
  const rider = await member();
  await as("authenticated", rider);
  await mustFail(`select horsegpt.admin_text_health()`);
  await mustFail(`select horsegpt.svc_text_outcome('SM12345678901', 'failed', 1)`);
  await mustFail(`select horsegpt.text_counts()`);
  await mustFail(`select * from horsegpt_lockbox.text_outcomes`);
});

await finish();
