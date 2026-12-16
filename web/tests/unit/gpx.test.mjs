// Unit tests for the GPX and CSV import parser.   node --test tests/unit/gpx.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvObjects, haversine, parseCsv, parseGpx, readDate, thin } from "../../lib/travel/gpx.ts";

const gpx = readFileSync(new URL("../fixtures/ride.gpx", import.meta.url), "utf8");

test("haversine: 0.001 degree of latitude is about 111 m", () => {
  const d = haversine({ lat: 40, lng: -105 }, { lat: 40.001, lng: -105 });
  assert.ok(Math.abs(d - 111.2) < 0.5, `got ${d}`);
});

test("reads a GPX track: name, date, minutes, distance, route", () => {
  const r = parseGpx(gpx);
  assert.equal(r.name, "Morning trail ride");
  assert.equal(r.date, "2026-11-02");
  assert.equal(r.points, 5);
  assert.equal(r.minutes, 30);
  // 3 x 111.2 m north + 0.0013 deg east at 40N (~110.7 m)
  assert.ok(Math.abs(r.distanceM - 444) <= 3, `distance ${r.distanceM}`);
  assert.equal(r.route.type, "LineString");
  assert.deepEqual(r.route.coordinates[0], [-105, 40, Date.parse("2026-11-02T15:00:00Z")]);
  assert.ok(r.avgSpeedMps > 0.2 && r.avgSpeedMps < 0.3);
});

test("thins long tracks and stays under 500 KB", () => {
  const pts = Array.from({ length: 20000 }, (_, i) =>
    `<trkpt lat="${(40 + i * 0.00001).toFixed(6)}" lon="-105.000000"><time>${new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString()}</time></trkpt>`).join("");
  const r = parseGpx(`<gpx><trk><trkseg>${pts}</trkseg></trk></gpx>`);
  assert.equal(r.points, 20000);
  assert.equal(r.route.coordinates.length, 3000);
  assert.ok(JSON.stringify(r.route).length < 500_000);
  assert.equal(r.minutes, 333);
  assert.deepEqual(thin([1, 2, 3, 4, 5], 3), [1, 3, 5]);
});

test("route points and self-closing points work; bad files say why", () => {
  const r = parseGpx(`<gpx><rte><rtept lat="1" lon="2"/><rtept lat="1.001" lon="2"/></rte></gpx>`);
  assert.equal(r.points, 2);
  assert.equal(r.minutes, null);
  assert.throws(() => parseGpx("hello"), /isn't a GPX file/);
  assert.throws(() => parseGpx("<gpx></gpx>"), /No track points/);
});

test("CSV: quotes, commas, CRLF and headers", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\n'), [["a", "b"], ["x, y", 'say "hi"']]);
  const { headers, rows } = csvObjects("Name,Foal Year\nDash,2019\n\n");
  assert.deepEqual(headers, ["name", "foal_year"]);
  assert.deepEqual(rows, [{ name: "Dash", foal_year: "2019" }]);
});

test("dates", () => {
  assert.equal(readDate("2026-03-04"), "2026-03-04");
  assert.equal(readDate("3/4/2026"), "2026-03-04");
  assert.equal(readDate("02/30/2026"), null);
  assert.equal(readDate("soon"), null);
});
