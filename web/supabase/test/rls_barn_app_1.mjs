// Barn manager, part 1: who can read and change each new record, and records that try to point at another barn.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_1.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, one, world } from "./harness/barn_care-helpers.mjs";
import { add, call, chore, ranch } from "./harness/barn-app-helpers.mjs";

const TEAM_READS = ["barn_sites", "barn_pins", "barn_files", "barn_horse_jobs", "barn_repairs", "field_jobs", "stock_orders", "shift_templates"];

await check("a fresh apply leaves Barn closed until the switch is turned on", async () => {
  await db.query("reset role");
  const flag = await one("select enabled from horsegpt.feature_flags where key = 'app_barn_manager'");
  const on = await one("select horsegpt.barn_on() as on");
  if (flag.enabled !== false || on.on !== false) throw new Error(`Barn opened by default: flag ${flag.enabled}, barn_on ${on.on}`);
});
await check("the team reads locations, pins, files, jobs, repairs, field work, orders and shift plans; a client and a stranger don't", async () => {
  const w = await ranch();
  await add(w.S, "barn_pins", { barn_id: w.barn, name: "Main water", kind_key: "water_shutoff" });
  await add(w.S, "barn_files", { barn_id: w.barn, title: "Barn plan", kind: "blueprint", path: `user/${w.S.id}/plan.jpg` });
  await add(w.S, "barn_horse_jobs", { barn_id: w.barn, animal_id: w.dash, duty_key: "ride", user_id: w.S.id });
  await add(w.S, "barn_repairs", { barn_id: w.barn, title: "Ladder rung" });
  await add(w.S, "field_jobs", { barn_id: w.barn, place_id: w.field, job_key: "water", on_date: "2026-12-26" });
  await add(w.S, "stock_orders", { barn_id: w.barn });
  await add(w.S, "shift_templates", { barn_id: w.barn, name: "Morning", starts: "06:00", ends: "10:00" });
  for (const t of TEAM_READS) {
    await as("authenticated", w.S.id);
    if ((await cnt(`select count(*) n from horsegpt.${t}`)) < 1) throw new Error(`the team can't read ${t}`);
    for (const who of [w.C, w.X]) {
      await as("authenticated", who.id);
      eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} for somebody not on the team`);
    }
  }
});
await check("somebody without edit access can report a repair and tick a job but can't add areas, jobs or orders", async () => {
  const w = await ranch();
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.barn_member_update((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2), p_can_edit => false)", [w.barn, w.S.id]);
  const job = await add(w.O, "barn_horse_jobs", { barn_id: w.barn, animal_id: w.dash, duty_key: "ride" });
  await add(w.S, "barn_repairs", { barn_id: w.barn, title: "Loose board" });
  await add(w.S, "barn_job_ticks", { barn_id: w.barn, job_id: job, on_date: "2026-12-26" });
  await mustFail("insert into horsegpt.barn_sites (barn_id, name) values ($1, 'x')", [w.barn], /row-level security/);
  await mustFail("insert into horsegpt.stock_orders (barn_id) values ($1)", [w.barn], /row-level security/);
  await mustFail("insert into horsegpt.barn_horse_jobs (barn_id, animal_id) values ($1, $2)", [w.barn, w.dash], /row-level security/);
});
await check("a boarder sees the card and jobs of their own horse only", async () => {
  const w = await ranch();
  await add(w.S, "barn_horse_cards", { barn_id: w.barn, animal_id: w.dash, turnout_gear: "Fly mask" });
  await add(w.S, "barn_horse_cards", { barn_id: w.barn, animal_id: w.rio, turnout_gear: "Bell boots" });
  await add(w.S, "barn_horse_jobs", { barn_id: w.barn, animal_id: w.rio, duty_key: "turnout" });
  const seen = await call(w.C, "select animal_id from horsegpt.barn_horse_cards");
  eq(seen.map((r) => r.animal_id), [w.rio], "cards a boarder sees");
  eq((await call(w.C, "select 1 from horsegpt.barn_horse_jobs")).length, 1, "jobs a boarder sees");
});
await check("a record can't point at another barn's area, horse, tool, stock or person", async () => {
  const w = await ranch(), z = await world();
  const theirs = await add(z.O, "barn_places", { barn_id: z.barn, kind: "stall", name: "Theirs" });
  const tool = await add(z.O, "equipment", { barn_id: z.barn, kind: "other", name: "Their tractor" });
  const hay = await add(z.O, "inventory_items", { barn_id: z.barn, kind: "hay", name: "Their hay", on_hand: 5 });
  const tries = [
    ["barn_repairs (barn_id, title, place_id) values ($1, 'x', $2)", theirs, /HG_PLACE/], ["barn_repairs (barn_id, title, equipment_id) values ($1, 'x', $2)", tool, /HG_TOOL/],
    ["barn_horse_jobs (barn_id, animal_id) values ($1, $2)", z.dash, /HG_NOT_AT_BARN/], ["barn_repairs (barn_id, title, user_id) values ($1, 'x', $2)", z.S.id, /HG_NOT_ON_TEAM/],
    ["field_jobs (barn_id, place_id, on_date, stock_item_id) values ($1, (select id from horsegpt.barn_places where name = 'East field'), '2026-12-26', $2)", hay, /HG_STOCK/],
    ["barn_places (barn_id, kind, name, site_id) values ($1, 'stall', 'x', $2)", z.barn, /HG_SITE/],
  ];
  await as("authenticated", w.O.id);
  for (const [sql, id, why] of tries) await mustFail(`insert into horsegpt.${sql}`, [w.barn, id], why);
});
await check("a tick can't be hung on another barn's job or turnout group", async () => {
  const w = await ranch(), z = await world();
  const job = await add(z.O, "barn_horse_jobs", { barn_id: z.barn, animal_id: z.dash, duty_key: "ride" });
  await as("authenticated", w.O.id);
  await mustFail("insert into horsegpt.barn_job_ticks (barn_id, job_id, on_date) values ($1, $2, '2026-12-26')", [w.barn, job], /HG_BARN/);
});
await check("a kid's chore is seen by the kid it is for, and a stranger at the barn's edge sees nothing", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, { assignees: [w.C.id] }, { for_kids: true, points: 5 });
  eq((await call(w.C, "select points from horsegpt.chore_details where event_id = $1", [id])).length, 1, "the person it is for");
  eq((await call(w.V, "select points from horsegpt.chore_details")).length, 0, "a vet on one horse");
});
await check("only the owner or a manager changes barn rules, and everybody on the barn reads the house rules", async () => {
  const w = await ranch();
  await as("authenticated", w.S.id);
  await mustFail("insert into horsegpt.barn_rules (barn_id, house_rules) values ($1, 'x')", [w.barn], /row-level security/);
  await add(w.M, "barn_rules", { barn_id: w.barn, house_rules: "Shut the gate" });
  eq((await call(w.C, "select house_rules from horsegpt.barn_rules"))[0]?.house_rules, "Shut the gate", "what a boarder reads");
  eq((await call(w.X, "select 1 from horsegpt.barn_rules")).length, 0, "a stranger");
});
await check("codes, PINs and TV secrets can't be read from their tables by anybody", async () => {
  const w = await ranch();
  await as("authenticated", w.O.id);
  for (const t of ["barn_pin_codes", "barn_staff_pins", "barn_kiosk_misses"]) await mustFail(`select * from horsegpt.${t}`, [], /permission denied/);
  await mustFail("select secret_hash from horsegpt.barn_screens", [], /permission denied/);
});
await check("a pinned ranch is only its member's own", async () => {
  const w = await ranch();
  await as("authenticated", w.O.id);
  await db.query("insert into horsegpt.pinned_farms (farm_id) values ($1)", [w.barn]);
  eq((await call(w.S, "select 1 from horsegpt.pinned_farms")).length, 0, "somebody else's pins");
  await mustFail("insert into horsegpt.pinned_farms (farm_id, user_id) values ($1, $2)", [w.barn, w.O.id], /row-level security/);
});
await check("every change to stock is written down with who and why", async () => {
  const w = await ranch();
  const hay = await add(w.S, "inventory_items", { barn_id: w.barn, kind: "hay", name: "Coastal", unit: "bales", on_hand: 100, site_id: w.site });
  await call(w.S, "update horsegpt.inventory_items set on_hand = 90 where id = $1", [hay]);
  await call(w.S, "select horsegpt.stock_change($1, 10, 'moved', null, $2)", [hay, w.far]);
  await call(w.S, "select horsegpt.stock_change($1, 40, 'bought', null, null, 1200, 'Feed store')", [hay]);
  eq((await call(w.S, "select change::float c, why from horsegpt.stock_moves where item_id = $1 order by created_at, left_after", [hay])).length, 4, "moves on the item");
  const all = await call(w.S, "select site_id, on_hand::float n from horsegpt.inventory_items where name = 'Coastal' order by on_hand");
  eq(all.map((r) => r.n), [10, 120], "how much is where");
  eq((await one("select last_bought_from f, last_price_cents::int c from horsegpt.inventory_items where id = $1", [hay])), { f: "Feed store", c: 1200 }, "last bought");
  await mustFail("select horsegpt.stock_change($1, 500, 'used')", [hay], /HG_NOT_ENOUGH/);
  await mustFail("insert into horsegpt.stock_moves (barn_id, item_id, change, left_after) values ($1, $2, 1, 1)", [w.barn, hay], /permission denied/);
});
await check("a chore report is read by who did it, their linked parent and the team, and by nobody else", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, { assignees: [w.C.id] });
  await call(w.C, "select horsegpt.chore_report($1, $2)", [id, "2026-12-26T14:00:00Z"]);
  await db.query("reset role");
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt where gp.user_id = $1 and gt.user_id = $2`, [w.AD.id, w.C.id]);
  for (const [who, sees, label] of [[w.C, 1, "who did it"], [w.S, 1, "the team"], [w.AD, 1, "the linked parent"], [w.X, 0, "a stranger"]]) {
    await as("authenticated", who.id);
    eq(await cnt("select count(*) n from horsegpt.chore_reports where event_id = $1", [id]), sees, label);
  }
});
await finish();
