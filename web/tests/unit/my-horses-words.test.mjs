// My Horses W5 (spec 6.9): spoken words to keys in either language, and read back in the listener's language.
// ST-037: 'cuarto de milla' lands on the Quarter Horse key. ST-054: 'yegua alazana, nacida en 2019' is heard in
// Spanish, saved as keys, read back in Spanish; the owner sees 'chestnut mare, 2019'.
import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, fold, parseSpoken } from "../../src/features/my-horses/domain/spoken-horse.ts";

const es = {
  sex: [{ key: "mare", label: "Yegua", aliases: ["Mare"] }, { key: "gelding", label: "Castrado", aliases: ["capón", "Gelding"] }],
  color: [{ key: "chestnut", label: "Alazán", aliases: ["alazan", "alazana", "Chestnut"] }, { key: "bay", label: "Zaino", aliases: ["zaina", "Bay"] }],
  breed: [{ key: "quarter_horse", label: "Cuarto de Milla", aliases: ["qh", "aqha", "Quarter Horse"] }],
};
const en = {
  sex: [{ key: "mare", label: "Mare", aliases: [] }, { key: "gelding", label: "Gelding", aliases: [] }],
  color: [{ key: "chestnut", label: "Chestnut", aliases: [] }, { key: "bay", label: "Bay", aliases: [] }],
  breed: [{ key: "quarter_horse", label: "Quarter Horse", aliases: ["qh"] }],
};
const YEAR = 2026;

test("ST-037: cuarto de milla is the Quarter Horse key", () => {
  assert.equal(parseSpoken("Es una cuarto de milla", es, YEAR).breed, "quarter_horse");
});

test("ST-054: Spanish words saved as keys, read back in both languages", () => {
  const h = parseSpoken("yegua alazana, nacida en 2019", es, YEAR);
  assert.deepEqual(h, { foal_year: 2019, sex: "mare", color: "chestnut" });
  assert.equal(describe(h, es, "es"), "yegua alazán, 2019");
  assert.equal(describe(h, en, "en"), "chestnut mare, 2019");
});

test("accents, case and future years", () => {
  assert.equal(fold("ALAZÁN  Capón!"), "alazan capon");
  assert.equal(parseSpoken("CAPÓN zaino 2099", es, YEAR).foal_year, undefined);
  assert.equal(parseSpoken("nothing useful", es, YEAR).sex, undefined);
});
