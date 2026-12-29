// A switch that lets money be paid is the Owner's to turn on (20261226210000, 20261226211000). Any admin can turn it off.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_money_switches.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, one, world } from "./harness/barn_care-helpers.mjs";

const set = "select horsegpt.admin_set_flag($1, $2, 'Trying the switch in a test') r";
const state = async (key) => { await asOwner(); return one("select enabled, touches_money from horsegpt.feature_flags where key = $1", [key]); };

for (const key of ["money_card_pay", "market_card_pay"]) {
  await check(`${key} starts off, and an admin who isn't the Owner can't turn it on`, async () => {
    const w = await world();
    eq(await state(key), { enabled: false, touches_money: true }, "how it starts");
    await as("authenticated", w.AD.id);
    await mustFail(set, [key, true], /Only the Owner can switch on anything that touches money/);
    await as("authenticated", w.X.id);
    await mustFail(set, [key, true], /Only an admin can flip switches/);
    eq((await state(key)).enabled, false, "still off");
  });
  await check(`${key}: the Owner is asked twice, and any admin can turn it off`, async () => {
    const w = await world();
    await asOwner();
    await db.query("insert into horsegpt.admins (user_id, role) values ($1, 'owner')", [w.O.id]);
    await as("authenticated", w.O.id);
    eq((await one(set, [key, true])).r, "confirm_needed", "first press");
    eq((await one("select enabled from horsegpt.feature_flags where key = $1", [key])).enabled, false, "still off");
    await db.query(set, [key, true]);
    eq((await state(key)).enabled, true, "second press");
    await as("authenticated", w.AD.id);
    await db.query(set, [key, false]);
    eq((await state(key)).enabled, false, "off");
  });
}
await check("no other switch about cards or payouts is left open to every admin", async () => {
  await asOwner();
  eq(await cnt("select count(*) n from horsegpt.feature_flags where key like '%card_pay%' and not touches_money"), 0, "card switches");
});
await finish();
