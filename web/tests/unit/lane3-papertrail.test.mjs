import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlainPaper, needsAiFallback } from "../../src/features/papertrail/domain/parse-plain.ts";
import { secondCheck } from "../../src/features/papertrail/domain/second-check.ts";
import { stripExifGps, webpThumbPath } from "../../src/features/papertrail/domain/exif-strip.ts";
import { matchCsvColumns, farmExportRows } from "../../src/features/papertrail/domain/csv-match.ts";

test("plain PDF text maps page box and quote", () => {
  const fields = parsePlainPaper("Registered name: Dusty\nSire: Peppy\nFoal date: 2018-04-01", 2);
  assert.equal(fields.find((f) => f.key === "sire")?.quote, "Sire: Peppy");
  assert.equal(fields[0]?.page, 2);
  assert.equal(needsAiFallback("scan", 20), true);
});

test("second checker flags two foal dates or sires", () => {
  const hits = secondCheck({ foal_date: "2018-04-01", sire: "Peppy" }, { foal_date: "2018-05-01", sire: "Peppy" });
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.kind, "foal_date");
});

test("JPEG APP1 EXIF is stripped and thumb path is webp", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);
  const out = stripExifGps(jpeg);
  assert.equal(out.stripped, true);
  assert.equal(out.bytes.includes(0xe1), false);
  assert.equal(webpThumbPath("horse.jpg"), "horse.thumb.webp");
});

test("CSV columns match and farm export writes a header", () => {
  const mapped = matchCsvColumns(["Barn Name", "Sire"]);
  assert.equal(mapped[0]?.target, "barn_name");
  assert.match(farmExportRows([{ registered_name: "Dusty", barn_name: "D" }]), /registered_name/);
});
