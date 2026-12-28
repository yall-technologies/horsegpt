// Unit tests for reading a stock list and writing the CSV.   node --test tests/unit/stock-sheet.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRows, guessColumns, parseSheet, readDay, readSheet, toStockRow } from "../../src/features/cattle-stock/domain/sheet.ts";
import { csvCell, toCsv } from "../../src/features/cattle-stock/domain/csv.ts";

test("lines split on commas, tabs or semicolons, with quoted cells", () => {
  assert.deepEqual(parseSheet('tag,notes\r\n1,"red, ""old"""\n\n2,x'), [["tag", "notes"], ["1", 'red, "old"'], ["2", "x"]]);
  assert.deepEqual(parseSheet("1\tblack\n2\tred"), [["1", "black"], ["2", "red"]]);
  assert.deepEqual(parseSheet("\uFEFFtag;color\n1;red"), [["tag", "color"], ["1", "red"]]);
});

test("headings are guessed; without them the first column is the tag", () => {
  assert.deepEqual(guessColumns(["ID", "Ear Tag", "Colour", "DOB", "Weight (lb)", "Other"]), [null, "tag", "color", "born", "weight", null]);
  assert.equal(guessColumns(["101", "Black"]), null);
  assert.deepEqual(readSheet("101,Black\n102,Red"), { records: [{ tag: "101" }, { tag: "102" }], headings: false });
  assert.deepEqual(readSheet("Tag,Color\n101,'-dun").records, [{ tag: "101", color: "-dun" }]);
});

test("days in the forms people write them", () => {
  assert.equal(readDay("3/14/2025"), "2025-03-14");
  assert.equal(readDay("2025-03"), "2025-03-01");
  assert.equal(readDay("2025"), "2025-01-01");
  assert.equal(readDay("2/30/2025"), null);
  assert.equal(readDay("14/3/2025"), null);
  assert.equal(readDay("last spring"), null);
});

test("a record becomes a row the database takes", () => {
  const { row, problems, skip } = toStockRow({ tag: " 7 ", sex: "steer", use: "Team roping", weight: "1,050 lbs", born: "3/14/2025", kind: "Yak" });
  assert.equal(skip, false);
  assert.deepEqual(problems, []);
  assert.deepEqual([row.tag, row.kind, row.kind_other, row.sex, row.use_for, row.weight_lb, row.born_on, row.name], ["7", "other", "Yak", "steer", "team_roping", 1050, "2025-03-14", null]);
  assert.equal(toStockRow({ tag: "8" }).row.kind, "cattle");
});

test("problems are said in words and wrong cells are left empty", () => {
  const bad = toStockRow({ tag: "9", weight: "heavy", born: "soon", official_id: "1" });
  assert.equal(bad.skip, false);
  assert.equal(bad.problems.length, 3);
  assert.deepEqual([bad.row.weight_lb, bad.row.born_on, bad.row.official_id], [null, null, null]);
  const all = checkRows([{ tag: "A1", official_id: "USA-1" }, { tag: "a1" }, { tag: "" }, { tag: "A2", official_id: "usa-1" }]);
  assert.deepEqual(all.map((c) => c.skip), [false, true, true, false]);
  assert.match(all[1].problems[0], /twice/);
  assert.equal(all[3].row.official_id, null);
});

test("CSV cells are quoted and never start a formula", () => {
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  for (const start of ["=", "+", "-", "@", "\t"]) assert.equal(csvCell(`${start}1`), `"'${start}1"`);
  assert.equal(csvCell(-5), '"-5"');
  assert.equal(csvCell(null), '""');
  assert.equal(toCsv([["a", 1], ["b", 2]]), '"a","1"\r\n"b","2"\r\n');
});
