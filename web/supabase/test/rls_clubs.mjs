// ClubBarn: riders with a parent, meetings, dues, record books, service hours and camps (20261227060300). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_clubs.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, linkParent, member } from "./harness/profiles_social-helpers.mjs";
import { enter, same, setting, val } from "./harness/social-helpers.mjs";

const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const KID_AGE = 9, TEEN_AGE = 15;
async function club({ people = [] } = {}) {
  await asOwner(); const lead = await member({ first_name: "Sample", last_name: "Leader" }); await enter(lead);
  const g = (await rows("select * from horsegpt.group_create('Sample riders club', 'club', null, 'open')"))[0].id;
  await db.query("select horsegpt.club_office_save($1, 'fourh', 'Sample County', 'Sample', current_date - 100, current_date + 200)", [g]);
  for (const p of people) { await enter(p); await db.query("select horsegpt.group_join($1)", [g]); }
  return { lead, g };
}
const kidOf = async (parent, name = "Jamie") => { await enter(parent); return (await rows("select * from horsegpt.guardian_add_child($1, 'Doe', $2::date, 'v1')", [name, birthDate(KID_AGE)]))[0]; };
async function family() {
  await asOwner(); const mom = await member(), other = await member(); const made = await kidOf(mom); await enter(mom);
  const child = (await rows("select child_id from horsegpt.my_children()"))[0].child_id; const { lead, g } = await club({ people: [mom, other] });
  await enter(mom); const rider = await val("select horsegpt.club_rider_join($1, $2)", [g, child]); await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [rider]);
  return { mom, other, lead, g, rider, child, made };
}
const FAMILY_TABLES = ["club_riders", "club_dues", "club_projects", "club_entries", "club_marks", "club_camp_riders", "club_health", "club_pickups"];

await check("a child is added only by their own parent, waits for a leader, and another family sees nothing of them", async () => {
  const { mom, other, lead, g, rider, child } = await family();
  await enter(other); await mustFail("select horsegpt.club_rider_join($1, $2)", [g, child], /HG_NOT_YOURS/);
  await enter(mom);
  await db.query("select horsegpt.club_health_save($1, $2)", [rider, { allergies: "Bees", call_first: "Sample Parent 555 010 0100" }]); await db.query("select horsegpt.club_pickup_set($1, 'Sample Aunt', 'Aunt', '555 010 0101')", [rider]);
  const p = await val("select horsegpt.club_project_save($1, null, $2)", [rider, { kind: "horse", title: "My horse year" }]); await db.query("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "hours", day: "2026-01-01", what: "Brushed", minutes: 30 }]);
  await enter(lead); await db.query("select horsegpt.club_dues_add($1, null, 'Season dues', 2500, current_date)", [g]); const m = await val("select horsegpt.club_meeting_save($1, null, $2)", [g, { title: "First meeting", starts_at: "2026-02-01T18:00:00Z" }]); await db.query("select horsegpt.club_came($1, $2)", [m, [rider]]);
  const camp = await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 2 }]); await enter(mom); await db.query("select horsegpt.club_camp_join($1, $2)", [camp, rider]);
  for (const t of FAMILY_TABLES) {
    await enter(mom); same(Number(await val(`select count(*) from horsegpt.${t}`)), 1, `parent ${t}`); await enter(lead); same(Number(await val(`select count(*) from horsegpt.${t}`)), 1, `leader ${t}`); await enter(other); same(Number(await val(`select count(*) from horsegpt.${t}`)), 0, `other family ${t}`);
  }
  same(await rows("select * from horsegpt.club_roster($1)", [g]), [], "no names for others"); same(await rows("select * from horsegpt.club_camp_list($1)", [camp]), [], "nor at camp"); same(Number(await val("select count(*) from horsegpt.club_meetings")), 0, "nor where and when the club meets");
  await enter(lead); same((await rows("select name, child, mine from horsegpt.club_roster($1)", [g])), [{ name: "Jamie D.", child: true, mine: false }], "leader's roster shows a first name and a letter");
  await mustFail("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Somebody" }], /HG_NOT_YOURS/); await mustFail("select horsegpt.club_pickup_set($1, 'Somebody')", [rider], /HG_NOT_YOURS/); await mustFail("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "done", day: "2026-01-01", what: "X" }], /HG_NOT_YOURS/);
  await db.query("select horsegpt.club_rider_set($1, 'left')", [rider]); same(Number(await val("select count(*) from horsegpt.club_health")), 0, "once they leave, leaders can't open the form");
});

await check("a stranger to the club reads and writes nothing", async () => {
  const { g, rider } = await family(); await asOwner(); const x = await member(); await enter(x);
  for (const t of [...FAMILY_TABLES, "club_officers", "club_meetings", "club_camps", "club_updates"]) same(Number(await val(`select count(*) from horsegpt.${t}`)), 0, t);
  for (const [sql, args, want] of [["select horsegpt.club_rider_join($1)", [g], /HG_JOIN_FIRST/], ["select horsegpt.club_meeting_save($1, null, '{\"title\":\"X\"}')", [g], /HG_NOT_YOURS/], ["select horsegpt.club_dues_add($1, null, 'Dues', 100, current_date)", [g], /HG_NOT_YOURS/], ["select * from horsegpt.club_export($1)", [g], /HG_NOT_YOURS/], ["select horsegpt.club_rider_set($1, 'left')", [rider], /HG_NOT_YOURS/], ["select horsegpt.club_update_send($1, null, 'Hi')", [g], /HG_NOT_YOURS/]]) await mustFail(sql, args, want);
  same(await val("select horsegpt.club_board($1)", [g]), null, "no numbers"); await mustFail("insert into horsegpt.club_updates (group_id, body) values ($1, 'x')", [g], /permission denied/);
});

await check("a teen's linked parent sees what the teen's club holds and fills the health form; an unlinked adult doesn't", async () => {
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }), dad = await member(), other = await member();
  const { lead, g } = await club({ people: [other] }); await asOwner(); await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'member', 'active', now())", [g, teen]);
  await enter(teen); const r = await val("select horsegpt.club_rider_join($1)", [g]); await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [r]);
  await enter(dad); same(Number(await val("select count(*) from horsegpt.club_riders")), 0, "before the link");
  await asOwner(); await linkParent(dad, teen); await enter(dad); same(Number(await val("select count(*) from horsegpt.club_riders")), 1, "after the link");
  await enter(teen); await mustFail("select horsegpt.club_health_save($1, $2)", [r, { call_first: "Me myself" }], /HG_ASK_PARENT/); await enter(dad); await db.query("select horsegpt.club_health_save($1, $2)", [r, { call_first: "Sample Dad" }]);
  await enter(lead); const camp = await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 2 }]);
  await enter(teen); await mustFail("select horsegpt.club_camp_join($1, $2)", [camp, r], /HG_ASK_PARENT/); await enter(dad); same(await val("select horsegpt.club_camp_join($1, $2)", [camp, r]), "in", "the parent asks for the place");
  await enter(lead); await db.query("select horsegpt.club_update_send($1, null, 'Bring boots')", [g]); for (const [u, n] of [[dad, 1], [teen, 1]]) { await enter(u); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'club_update'")), n, "both told"); }
  await enter(other); same(Number(await val("select count(*) from horsegpt.club_riders")), 0, "another adult in the club");
});

await check("a book is handed in, signed by a leader who isn't family, and can't be changed after", async () => {
  const { mom, lead, g, rider } = await family(); await enter(mom);
  const p = await val("select horsegpt.club_project_save($1, null, $2)", [rider, { kind: "horse", title: "My horse year" }]);
  const e = await val("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "spent", day: "2026-01-01", what: "Hay", cents: 5000 }]); await mustFail("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "done", day: "2099-01-01", what: "Later" }], /HG_BAD_TIME/);
  await enter(lead); await mustFail("select horsegpt.club_project_step($1, 'sign')", [p], /HG_NOT_HANDED_IN/); await enter(mom); await db.query("select horsegpt.club_project_step($1, 'hand_in')", [p]); await mustFail("select horsegpt.club_project_step($1, 'sign')", [p], /HG_NOT_YOURS/);
  await asOwner(); await db.query("update horsegpt.group_members set role = 'admin' where user_id = $1 and group_id = $2", [mom, g]); await enter(mom); await mustFail("select horsegpt.club_project_step($1, 'sign')", [p], /HG_NOT_YOUR_OWN/);
  await enter(lead); await db.query("select horsegpt.club_project_step($1, 'back', 'Add your goals')", [p]); await enter(mom); await db.query("select horsegpt.club_project_step($1, 'hand_in')", [p]); await enter(lead); await db.query("select horsegpt.club_project_step($1, 'sign', 'Well done')", [p]);
  await enter(mom); await mustFail("select horsegpt.club_project_save($1, $2, $3)", [rider, p, { kind: "horse", title: "Changed" }], /HG_SIGNED/); await mustFail("select horsegpt.club_entry_drop($1)", [e], /HG_SIGNED/); await mustFail("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "done", day: "2026-01-01", what: "X" }], /HG_SIGNED/);
  const s = await val("select horsegpt.club_entry_add($1, null, $2)", [rider, { kind: "service", day: new Date().toISOString().slice(0, 10), what: "Cleaned the arena", minutes: 90 }]); await mustFail("select horsegpt.club_service_check($1, true)", [s], /HG_NOT_YOUR_OWN/);
  await enter(lead); await db.query("select horsegpt.club_service_check($1, true)", [s]); const x = (await rows("select * from horsegpt.club_export($1)", [g]))[0]; same([x.rider, x.status, Number(x.spent_cents), Number(x.service_hours)], ["Jamie D.", "signed", 5000, 1.5], "the county line");
});

await check("a book brings in what the rider already logged, each record once and nobody else's", async () => {
  await asOwner(); const me = await member(), other = await member(); const { g, lead } = await club({ people: [me, other] }); await enter(me); const r = await val("select horsegpt.club_rider_join($1)", [g]);
  const p = await val("select horsegpt.club_project_save($1, null, $2)", [r, { kind: "sae", title: "My placement" }]); await db.query("insert into horsegpt.training_logs (kind, minutes, on_date) values ('fitness', 20, current_date), ('fitness', 25, current_date - 900)");
  await enter(other); await db.query("insert into horsegpt.training_logs (kind, minutes, on_date) values ('fitness', 45, current_date)"); await mustFail("select horsegpt.club_autofill($1)", [p], /HG_NOT_YOURS/);
  await enter(lead); await mustFail("select horsegpt.club_autofill($1)", [p], /HG_NOT_YOURS/);
  await enter(me); same(await val("select horsegpt.club_autofill($1)", [p]), 1, "one in the season"); same(await val("select horsegpt.club_autofill($1)", [p]), 0, "once"); same(await val("select sum(minutes)::int from horsegpt.club_entries"), 20, "mine only");
});

await check("a camp needs a health form for a minor, fills in turn, and a place that opens goes to the next one waiting", async () => {
  const { mom, lead, g, rider } = await family(); await asOwner(); const b = await member(); await enter(b); await db.query("select horsegpt.group_join($1)", [g]); const rb = await val("select horsegpt.club_rider_join($1)", [g]);
  await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [rb]); const camp = await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 1 }]);
  await enter(mom); await mustFail("select horsegpt.club_camp_join($1, $2)", [camp, rider], /HG_HEALTH_FIRST/); await enter(b); same(await val("select horsegpt.club_camp_join($1, $2)", [camp, rb]), "in", "a grown rider"); await mustFail("select horsegpt.club_camp_join($1, $2)", [camp, rider], /HG_NOT_YOURS/);
  await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]); same(await val("select horsegpt.club_camp_join($1, $2)", [camp, rider]), "waiting", "full");
  await enter(b); await db.query("select horsegpt.club_camp_join($1, $2, null, null, true)", [camp, rb]); await enter(mom); same((await rows("select status from horsegpt.club_camp_riders")), [{ status: "in" }], "moved up"); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'club_camp'")), 1, "told");
  await enter(lead); await db.query("select horsegpt.club_update_send($1, $2, 'Bring a hat')", [g, camp]); await enter(b); same(Number(await val("select count(*) from horsegpt.club_updates")), 0, "camp news stays with the camp's families"); await enter(mom); same(Number(await val("select count(*) from horsegpt.club_updates")), 1, "family");
  await setting("club_camp_riders_max", 5); await enter(lead); await mustFail("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Big camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 9 }], /HG_RATE_LIMIT: 5/);
});

await check("a leader under 18 opens no child's records and runs no office", async () => {
  const { mom, g, rider } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]);
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }); await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'admin', 'active', now())", [g, teen]);
  await enter(teen); for (const t of FAMILY_TABLES) same(Number(await val(`select count(*) from horsegpt.${t}`)), 0, t);
  same(await rows("select * from horsegpt.club_roster($1)", [g]), [], "no roster"); same((await val("select horsegpt.club_board($1)", [g])).leads, false, "not a leader here");
  await mustFail("select * from horsegpt.club_export($1)", [g], /HG_NOT_YOURS/); await mustFail("select horsegpt.club_rider_set($1, 'left')", [rider], /HG_NOT_YOURS/); await mustFail("select horsegpt.club_office_save($1, 'fourh', null, null, current_date, current_date + 9)", [g], /HG_NOT_YOURS/);
});

await check("a child's club records follow the child: a new name, a move to their own account, and gone when the parent takes them out", async () => {
  const { mom, lead, g, rider, child } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]);
  await enter(lead); await db.query("select horsegpt.club_officer_set($1, 'President', $2)", [g, rider]);
  await asOwner(); await db.query("update horsegpt_lockbox.child_riders set first_name = 'Robin' where id = $1", [child]); same(await val("select first_name from horsegpt.club_riders where id = $1", [rider]), "Robin", "renamed");
  const stranger = await member(); await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'member', 'active', now())", [g, stranger]);
  await enter(stranger); same((await rows("select name from horsegpt.club_officer_list($1)", [g])), [{ name: "Young rider R. D." }], "two letters for the rest of the club"); await enter(mom); same((await rows("select name from horsegpt.club_officer_list($1)", [g])), [{ name: "Robin D." }], "the family sees the name");
  await db.query("savepoint moved"); await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }); await linkParent(mom, teen);
  await db.query("update horsegpt_lockbox.child_riders set moved_to_user = $2, moved_at = now() where id = $1", [child, teen]);
  for (const [u, n] of [[teen, 1], [mom, 1], [stranger, 0]]) { await enter(u); same(Number(await val("select count(*) from horsegpt.club_health")), n, "after the move"); }
  await db.query("rollback to savepoint moved"); await enter(mom); await db.query("select horsegpt.guardian_remove_child($1)", [child]); await asOwner();
  for (const t of ["club_riders", "club_health", "club_officers"]) same(Number(await val(`select count(*) from horsegpt.${t}`)), 0, `${t} gone`);
});

await check("a child taken out of My kids leaves every club, the next in line gets the camp place, and a teen's own records stay", async () => {
  const { mom, other, lead, g, rider, child } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]); await db.query("select horsegpt.club_pickup_set($1, 'Sample Aunt', 'Aunt', '555 010 0101')", [rider]);
  const p = await val("select horsegpt.club_project_save($1, null, $2)", [rider, { kind: "horse", title: "My horse year" }]); await db.query("select horsegpt.club_entry_add($1, $2, $3)", [rider, p, { kind: "hours", day: "2026-01-01", what: "Groomed", minutes: 30 }]);
  await enter(other); const next = await val("select horsegpt.club_rider_join($1)", [g]); await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [next]); await db.query("select horsegpt.club_dues_add($1, $2, 'Season dues', 2500, current_date)", [g, rider]);
  const m = await val("select horsegpt.club_meeting_save($1, null, $2)", [g, { title: "First meeting", starts_at: "2099-02-01T18:00:00Z" }]), camp = await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 1 }]);
  await enter(mom); await db.query("select horsegpt.club_going($1, $2, 'yes')", [m, rider]); same(await val("select horsegpt.club_camp_join($1, $2)", [camp, rider]), "in", "the child has the place"); await enter(other); same(await val("select horsegpt.club_camp_join($1, $2)", [camp, next]), "waiting", "next in line");
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }); await linkParent(mom, teen); await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'member', 'active', now())", [g, teen]);
  await enter(teen); const own = await val("select horsegpt.club_rider_join($1)", [g]); await asOwner(); const link = "(select l.link_id from horsegpt_lockbox.links l where l.user_id = $1)";
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where minor_link = ${link}`, [teen]); same(Number(await val("select count(*) from horsegpt.club_riders where id = $1", [own])), 1, "the teen's own stay");
  for (const t of FAMILY_TABLES) same(Number(await val(`select count(*) from horsegpt.${t} where ${t === "club_riders" ? "id" : "rider_id"} = $1`, [rider])), 1, `${t} before`);
  await db.query("update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where child_id = $1", [child]); same(await val("select first_name from horsegpt_lockbox.child_riders where id = $1", [child]), "Jamie", "only the link ended");
  for (const t of FAMILY_TABLES) same(Number(await val(`select count(*) from horsegpt.${t} where ${t === "club_riders" ? "id" : "rider_id"} = $1`, [rider])), 0, `${t} gone`);
  same(await rows("select rider_id, status from horsegpt.club_camp_riders where camp_id = $1", [camp]), [{ rider_id: next, status: "in" }], "the place moved on"); same(Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'club_camp' and title like '%has a place at%'", [other])), 1, "and they are told");
  await enter(lead); same((await rows("select id from horsegpt.club_roster($1)", [g])).some((x) => x.id === rider), false, "off the leader's roster");
});

await check("a no from a leader leaves the waiting list and the family can read it; the called-off notice goes out once", async () => {
  const { mom, lead, g, rider } = await family(); await enter(mom); const s = await val("select horsegpt.club_entry_add($1, null, $2)", [rider, { kind: "service", day: "2026-01-01", what: "Cleaned the arena", minutes: 90 }]);
  await enter(lead); same((await val("select horsegpt.club_board($1)", [g])).service_waiting, 1, "waiting"); await db.query("select horsegpt.club_service_check($1, false)", [s]); same((await val("select horsegpt.club_board($1)", [g])).service_waiting, 0, "answered");
  await enter(mom); same(await val("select refused_at is not null from horsegpt.club_entries where id = $1", [s]), true, "the family sees the no"); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'club_rider'")), 1, "told they are in");
  await enter(lead); const m = { title: "First meeting", starts_at: "2099-02-01T18:00:00Z" }, id = await val("select horsegpt.club_meeting_save($1, null, $2)", [g, m]);
  for (const place of ["Barn", "Arena"]) await db.query("select horsegpt.club_meeting_save($1, $2, $3)", [g, id, { ...m, place, called_off: true }]);
  await enter(mom); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'club_meeting'")), 2, "one new, one called off");
});

const reads = async (uid, t) => { await enter(uid); return Number(await val(`select count(*) from horsegpt.${t}`)); };

await check("once a parent takes a child out, no leader puts them back; the family asks again first", async () => {
  const { mom, lead, g, rider, child } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]); await db.query("select horsegpt.club_rider_set($1, 'left')", [rider]);
  await enter(lead); await mustFail("select horsegpt.club_rider_set($1, 'in')", [rider], /HG_FAMILY_ASKS/); same(await reads(lead, "club_health"), 0, "the form stays closed");
  await enter(mom); await db.query("select horsegpt.club_rider_join($1, $2)", [g, child]); same(await reads(lead, "club_health"), 0, "asking alone doesn't open it"); await db.query("select horsegpt.club_rider_set($1, 'in')", [rider]); same(await reads(lead, "club_health"), 1, "asked again, then a yes");
});

await check("a parent who leaves the group takes their child out of the club with them", async () => {
  const { mom, lead, g, rider } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]); await db.query("select horsegpt.group_leave($1)", [g]);
  await asOwner(); same(await val("select status from horsegpt.club_riders where id = $1", [rider]), "left", "out"); same(await reads(lead, "club_health"), 0, "the form is closed");
});

await check("a place left by a deleted account goes to the next one waiting, whoever is deleted with it, and nobody is told when the whole group goes", async () => {
  await asOwner(); const people = []; for (let i = 0; i < 6; i++) people.push(await member({ first_name: "Sample", last_name: "Rider" })); const { lead, g } = await club({ people });
  const riders = []; for (const p of people) { await enter(p); riders.push(await val("select horsegpt.club_rider_join($1)", [g])); } await enter(lead); for (const r of riders) await db.query("select horsegpt.club_rider_set($1, 'in')", [r]);
  const camps = []; for (const [from, to] of [["2099-06-01", "2099-06-05"], ["2020-06-01", "2099-06-05"]]) camps.push(await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: from, to_on: to, places: 1 }])); const [camp, past] = camps;
  for (const c of camps) for (const [i, p] of people.entries()) { await enter(p); await db.query("select horsegpt.club_camp_join($1, $2)", [c, riders[i]]); }
  await asOwner(); await db.query("update horsegpt.club_camps set to_on = '2020-06-05' where id = $1", [past]);
  const stand = async (c) => { await asOwner(); return (await rows("select k.rider_id, k.status from horsegpt.club_camp_riders k where k.camp_id = $1 order by k.asked_at", [c])).map((x) => `${riders.indexOf(x.rider_id)} ${x.status}`); };
  const told = async (p) => Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'club_camp'", [p]));
  same(await stand(camp), ["0 in", "1 waiting", "2 waiting", "3 waiting", "4 waiting", "5 waiting"], "first come");
  await db.query("delete from auth.users where id = $1", [people[0]]); same(await stand(camp), ["1 in", "2 waiting", "3 waiting", "4 waiting", "5 waiting"], "the next one has it"); same([await told(people[1]), await told(people[2])], [1, 0], "and is told");
  same(await stand(past), ["1 waiting", "2 waiting", "3 waiting", "4 waiting", "5 waiting"], "a camp that is over stays as it was");
  await db.query("delete from auth.users where id = $1", [people[2]]); same(await stand(camp), ["1 in", "3 waiting", "4 waiting", "5 waiting"], "somebody waiting frees nothing");
  await db.query("delete from auth.users where id = any($1)", [[people[1], people[3]]]); same(await stand(camp), ["4 in", "5 waiting"], "two at once skip whoever is going too");
  const before = await told(people[5]); await db.query("delete from horsegpt.groups where id = $1", [g]); same(await told(people[5]), before, "no place is promised in a group that is gone");
});

await check("meetings, camps and updates are for leaders and for families a leader said yes to", async () => {
  const { mom, other, lead, g } = await family(); await enter(lead);
  await db.query("select horsegpt.club_meeting_save($1, null, $2)", [g, { title: "First meeting", starts_at: "2099-02-01T18:00:00Z", place: "Sample barn" }]); const camp = await val("select horsegpt.club_camp_save($1, null, $2)", [g, { title: "Summer camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 2 }]); await db.query("select horsegpt.club_update_send($1, null, 'Bring boots')", [g]);
  const inside = ["club_meetings", "club_camps", "club_updates"]; for (const t of inside) { same(await reads(mom, t), 1, `family ${t}`); same(await reads(other, t), 0, `in the group only ${t}`); }
  same(await val("select horsegpt.club_camp_free($1)", [camp]), null, "nor the places left"); same(Number(await val("select count(*) from horsegpt.notifications where kind in ('club_meeting', 'club_update', 'club_camp')")), 0, "nor a notice"); same((await val("select horsegpt.club_board($1)", [g])).inside, false, "told so");
  const r = await val("select horsegpt.club_rider_join($1)", [g]); same(await reads(other, "club_meetings"), 0, "asked"); await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [r]); same(await reads(other, "club_meetings"), 1, "after the yes");
});

await check("a group an admin has hidden gives its leaders nothing until it shows again", async () => {
  const { mom, lead, g, rider } = await family(); await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { call_first: "Sample Parent" }]); same(await reads(lead, "club_health"), 1, "open");
  await asOwner(); await db.query("select set_config('horsegpt.allow_hide', 'on', true)"); await db.query("update horsegpt.groups set hidden_at = now() where id = $1", [g]); for (const t of FAMILY_TABLES) same(await reads(lead, t), 0, t); await mustFail("select * from horsegpt.club_export($1)", [g], /HG_NOT_YOURS/);
  same(await reads(mom, "club_health"), 1, "the family keeps its own"); await asOwner(); await db.query("update horsegpt.groups set hidden_at = null where id = $1", [g]); same(await reads(lead, "club_health"), 1, "shown again");
});

await check("a teen who asks to join a club has their linked parent told then, before any yes", async () => {
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }), dad = await member(); await linkParent(dad, teen); const { g } = await club(); await asOwner(); await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'member', 'active', now())", [g, teen]);
  const told = async (u) => { await enter(u); return Number(await val("select count(*) from horsegpt.notifications where kind = 'club_rider'")); };
  await enter(teen); await db.query("select horsegpt.club_rider_join($1)", [g]); same([await told(dad), await told(teen)], [1, 0], "the parent"); await enter(teen); await db.query("select horsegpt.club_rider_join($1)", [g]); same(await told(dad), 1, "once");
});

await check("a rider still waiting for a yes, or who left, can't hand in a book; adding a rider again keeps their school and grade", async () => {
  const { mom, lead, g, rider, child } = await family(); await enter(mom); await db.query("select horsegpt.club_rider_join($1, $2, 'Sample School', '4')", [g, child]); await db.query("select horsegpt.club_rider_join($1, $2)", [g, child]);
  same(await rows("select school, grade, status from horsegpt.club_riders"), [{ school: "Sample School", grade: "4", status: "in" }], "kept");
  const kind = String(await val("select value #>> '{}' from horsegpt.system_settings where key = 'club_project_kinds'") ?? "").split(":")[0] || "horse"; await enter(mom);
  const book = await val("select horsegpt.club_project_save($1, null, $2)", [rider, { kind, title: "Sample book" }]);
  for (const status of ["asked", "left"]) { await asOwner(); await db.query("update horsegpt.club_riders set status = $1", [status]); await enter(mom); await mustFail("select horsegpt.club_project_step($1, 'hand_in')", [book], /HG_NOT_IN_YET/); }
  await asOwner(); await db.query("update horsegpt.club_riders set status = 'in'"); await enter(mom); await db.query("select horsegpt.club_project_step($1, 'hand_in')", [book]); same(Boolean(lead), true, "in again, handed in");
});

await finish();
