// A member saves the lines read from a paper to their own horse: fixed, left out or as read, all at once or not at all.
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { addUpload, assert, claim, clearQueue, complete, fieldId, horse, member, paperResult, readPaper } from "./harness/uploads-helpers.mjs";

const extra = [
  { field: "horse.sex", grp: "horse", value: "Mare", confidence: 0.9 }, { field: "horse.foal_date", grp: "horse", value: "April 7, 2019", confidence: 0.9 },
  { field: "sire", grp: "pedigree", value: "SAMPLE SIRE", confidence: 0.9 }, { field: "breeder", grp: "people", value: "Sample Breeder", confidence: 0.9 },
  { field: "riders", grp: "people", value: "Sample Rider", confidence: 0.9 }, { field: "results[]", grp: "results", value: "2020 Sample Futurity" },
];
const save = async (uid, up, h, answers = []) => { await as("authenticated", uid); return (await db.query(`select horsegpt.upload_lines_save($1, $2, $3) n`, [up, h, JSON.stringify(answers)])).rows[0].n; };
const facts = async (h) => { await asOwner(); return Object.fromEntries((await db.query(`select field, value from horsegpt.facts where subject_id = $1`, [h])).rows.map((r) => [r.field, r.value])); };
const horseRow = async (h) => { await asOwner(); return (await db.query(`select * from horsegpt.animals where id = $1`, [h])).rows[0]; };
const start = async () => { await clearQueue(); const me = await member(); const { up } = await readPaper(me, {}, extra); return { me, up, h: await horse(me) }; };

await check("a fix, a line left out and the rest as read, on the member's horse", async () => {
  const { me, up, h } = await start();
  const color = await fieldId(up, "horse.color"), reg = await fieldId(up, "horse.reg_no"), unread = await fieldId(up, "sire.sire");
  const n = await save(me, up, h, [{ id: color, value: "Brown" }, { id: reg, skip: true }, { id: unread, value: "SAMPLE GRANDSIRE" }]);
  const f = await facts(h);
  assert(f["horse.color"] === "Brown" && !f["horse.reg_no"] && f["sire.sire"] === "SAMPLE GRANDSIRE" && f.breeder === "Sample Breeder", JSON.stringify(f));
  assert(!f.riders && !f["results[]"] && n === Object.keys(f).length, `${n} ${JSON.stringify(f)}`);
  const u = (await db.query(`select status, animal_id from horsegpt.uploads where id = $1`, [up])).rows[0];
  assert(u.status === "saved" && u.animal_id === h, JSON.stringify(u));
});

await check("empty details on the horse are filled, filled ones are never changed", async () => {
  const { me, up, h } = await start();
  await asOwner();
  await db.query(`update horsegpt.animals set color = 'Grullo' where id = $1`, [h]);
  await save(me, up, h);
  const r = await horseRow(h);
  assert(r.color === "Grullo" && r.sex === "mare" && r.foal_year === 2019 && r.sire === "SAMPLE SIRE" && r.name === "Sample Noble Grove", JSON.stringify(r));
});

await check("two papers that disagree are both kept and marked, and the owner picks", async () => {
  const { me, up, h } = await start();
  await save(me, up, h);
  const second = await addUpload(me);
  await complete((await claim()).job_id, paperResult());
  await save(me, second, h, [{ id: await fieldId(second, "horse.color"), value: "Black" }]);
  await as("authenticated", me);
  const both = (await db.query(`select fact_id, value, status from horsegpt.fact_sources('animal', $1, 'horse.color')`, [h])).rows;
  assert(both.length === 2 && both.every((x) => x.status === "disputed"), JSON.stringify(both));
  await db.query(`select horsegpt.fact_pick($1)`, [both.find((x) => x.value === "Black").fact_id]);
  const after = (await db.query(`select value, status from horsegpt.fact_sources('animal', $1, 'horse.color')`, [h])).rows;
  assert(after.find((x) => x.value === "Black").status === "current" && after.find((x) => x.value === "Bay").status === "not_chosen", JSON.stringify(after));
});

await check("nobody else can save the lines, use someone else's horse, or answer another file's line", async () => {
  const { me, up, h } = await start();
  await asOwner();
  const other = await member();
  const theirs = await horse(other, "Sample Other");
  await as("authenticated", other);
  await mustFail(`select horsegpt.upload_lines_save($1, $2)`, [up, theirs], /HG_NOT_OWNER/);
  await as("authenticated", me);
  await mustFail(`select horsegpt.upload_lines_save($1, $2)`, [up, theirs], /HG_NOT_FOUND/);
  const { up: up2 } = await readPaper(me);
  const line = await fieldId(up2, "horse.color");
  await as("authenticated", me);
  await mustFail(`select horsegpt.upload_lines_save($1, $2, $3)`, [up, h, JSON.stringify([{ id: line, skip: true }])], /HG_NOT_FOUND/);
  await as("anon", null);
  await mustFail(`select horsegpt.upload_lines_save($1, $2)`, [up, h]);
  assert(Object.keys(await facts(h)).length === 0, "nothing saved");
});

await check("one bad answer saves nothing, and a file can't be saved twice", async () => {
  const { me, up, h } = await start();
  const color = await fieldId(up, "horse.color");
  await as("authenticated", me);
  await mustFail(`select horsegpt.upload_lines_save($1, $2, $3)`, [up, h, JSON.stringify([{ id: color, value: " " }])], /HG_NO_VALUE/);
  assert(Object.keys(await facts(h)).length === 0, "nothing saved");
  await save(me, up, h);
  await mustFail(`select horsegpt.upload_lines_save($1, $2)`, [up, h], /HG_NOT_READY/);
});
await finish();
