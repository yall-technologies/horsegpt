import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { one, rows } from "./harness/barn_care-helpers.mjs";
import { call } from "./harness/barn-app-helpers.mjs";
import { FIRST, D, at, same, PLAN, start, list, act, done, back, save, wrote, finishAll, each, tap } from "./harness/group4-moves-helpers.mjs";

// A daily chore changed into one that comes up once, and back, and moved after that: every day that was done has its own bill, whatever the item was before.
const ONCE = { repeat_freq: "none", repeat_until: null }, bills = async (s) => { await asOwner(); return (await rows("select to_char(on_date, 'DD') d from horsegpt.barn_charges where barn_id = $1 order by 1", [s.w.barn])).map((x) => Number(x.d)); };
await check("a daily chore done and billed, then made into a chore that comes up once on another day: that day is billed too", async () => {
  const s = await start(), wed = await at(D), sat = await at(12), sun = await at(13, "15:00");
  await done(s, s.id, wed); await save(s, s.id, await at(FIRST), "all", sat, ONCE);
  same((await list(s)).map((x) => x.status), ["open"], "still to do");
  await done(s, s.id, sat); same(await wrote(s), each(2), "both done"); same(await bills(s), [D, 12], "both billed");
  await done(s, s.id, sat); same(await wrote(s), each(2), "Done tapped again");
  await save(s, s.id, sat, "all", sun, ONCE); await done(s, s.id, sun); same(await wrote(s), each(2), "moved to Sunday and tapped again");
  await back(s, s.id, sun); same(await wrote(s), each(1), "Sunday put back"); same(await bills(s), [D], "Wednesday keeps its bill");
  await done(s, s.id, sun); same(await wrote(s), each(2), "Sunday done again");
});
await check("a chore that comes up once, done, made daily and then into another single day: two days, two of everything, and its page offers Done", async () => {
  const s = await start("09:00", { repeat_freq: "none" }), mon = await at(FIRST), sat = await at(12);
  await done(s, s.id, mon); await save(s, s.id, mon, "all", mon, PLAN); await save(s, s.id, mon, "all", sat, ONCE);
  same((await call(s.w.O, "select horsegpt.calendar_item($1, $2) ->> 'status' t", [s.id, sat]))[0].t, "open", "its page");
  await done(s, s.id, sat); same(await wrote(s), each(2), "both done");
});
await check("done, moved to another day and only then made daily: the moved day is billed already, and can be put back", async () => {
  const s = await start("09:00", { repeat_freq: "none" }), wed = await at(D);
  await done(s, s.id, await at(FIRST)); await save(s, s.id, await at(FIRST), "all", wed, ONCE); await save(s, s.id, wed, "all", wed, PLAN);
  await done(s, s.id, wed); same(await wrote(s), each(1), "tapped again");
  await back(s, s.id, wed); same(await wrote(s), each(0), "put back");
  await finishAll(s); same(await wrote(s), each(3), "Wednesday to Friday");
});
await check("one day changed on its own, made daily, then into a single day: each day done is billed", async () => {
  const s = await start(), wed = await at(D), n = await save(s, s.id, wed, "one", wed, ONCE);
  await done(s, n, wed); await save(s, n, wed, "all", wed, { ...PLAN, repeat_until: "2026-12-14" }); await done(s, n, await at(10));
  await save(s, n, wed, "all", await at(12), ONCE); await done(s, n, await at(12));
  same(await wrote(s), each(3), "Wednesday, Thursday and Saturday"); same(await bills(s), [9, 10, 12], "bills");
});
await check("a daily chore made into one single later time of a day that was done already: it is done, not done twice", async () => {
  const s = await start(); await done(s, s.id, await at(D)); await done(s, s.id, await at(D + 1));
  await save(s, s.id, await at(FIRST), "all", await at(D, "17:00"), ONCE);
  same((await list(s)).map((x) => x.status), ["done"], "Wednesday"); await back(s, s.id, await at(D, "17:00"));
  same(await wrote(s), each(1), "Wednesday put back"); same(await bills(s), [D + 1], "Thursday keeps its bill");
});
await check("on the client's bill already: put back, moved and done again bills nothing more, but another day does", async () => {
  const invoice = (s) => tap(s, "select horsegpt.barn_charges_bill($1, $2, '2026-12-01')", [s.w.barn, s.w.C.id]);
  const s = await start("09:00", { repeat_freq: "none" }), mon = await at(FIRST), wed = await at(D);
  await done(s, s.id, mon); await invoice(s); await back(s, s.id, mon); same((await wrote(s))[0], 1, "the invoice keeps it");
  await save(s, s.id, mon, "all", wed, ONCE); await done(s, s.id, wed); same(await wrote(s), each(1), "moved and done again");
  const t = await start(); await done(t, t.id, wed); await invoice(t); await save(t, t.id, await at(FIRST), "all", await at(12), ONCE);
  await done(t, t.id, await at(12)); same(await wrote(t), each(2), "another day"); await back(t, t.id, await at(12)); same(await wrote(t), each(1), "and put back");
});
await check("the date on a bill changed by hand: Done tapped again doesn't bill the day twice", async () => {
  const s = await start(), wed = await at(D); await done(s, s.id, wed);
  await call(s.w.O, "update horsegpt.barn_charges set on_date = '2026-12-01' where from_id = $1", [s.id]);
  await done(s, s.id, wed); same(await wrote(s), each(1), "one bill"); await back(s, s.id, wed); same(await wrote(s), each(0), "put back");
});

// The same rule in any order: taps, moves and changes picked by a counter, the same ones on every run. After each step there is one of everything for each day marked done.
for (let walk = 1; walk <= 40; walk++) await check(`forty orders of done, put back, moved and changed, number ${walk}`, async () => {
  let seed = walk * 7919; const pick = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); }, steps = [];
  const s = await start("09:00", pick(2) ? PLAN : { repeat_freq: "none" });
  const marked = async () => { await asOwner(); return (await one("select count(*)::int n from horsegpt.calendar_occurrences o join horsegpt.calendar_events e on e.id = o.event_id where e.barn_id = $1 and o.status = 'done'", [s.w.barn])).n; };
  for (let i = 0; i < 9; i++) {
    const shown = await list(s), x = shown[pick(shown.length || 1)], what = pick(5), n = 7 + pick(6), clock = pick(3) ? "09:00" : "17:00", scope = ["one", "from", "all"][pick(3)], single = pick(2);
    if (!x) break;
    const before = await marked(); let change = 0;
    await db.query("savepoint step");
    try {
      if (what < 2 && x.status === "open") { await done(s, x.event_id, x.original_at); change = 1; steps.push(`done ${x.original_at.toISOString()}`); }
      else if (what === 2 && x.status === "done") { await back(s, x.event_id, x.original_at); change = -1; steps.push(`put back ${x.original_at.toISOString()}`); }
      else if (what === 3) { await act(s, x.event_id, x.original_at, "move", await at(n)); steps.push(`${x.original_at.toISOString()} moved to ${n}`); }
      else if (what === 4) { await save(s, x.event_id, x.original_at, scope, await at(n, clock), single ? ONCE : { ...PLAN, repeat_until: "2026-12-14" }); steps.push(`${scope} from ${x.original_at.toISOString()} to ${n} ${clock} ${single ? "once" : "daily"}`); }
    } catch (e) { if (!/HG_(CHANGED|NO_SUCH_DATE)/.test(e.message)) throw e; await db.query("rollback to savepoint step"); change = 0; }
    same(await marked(), before + change, `days marked done after ${steps.join("; ")}`);
    same(await wrote(s), each(before + change), `bills, doses, points, photos after ${steps.join("; ")}`);
  }
  await finishAll(s); same(await wrote(s), each(await marked()), `all done after ${steps.join("; ")}`);
});

await finish();
