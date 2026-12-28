// Arena and course designer: templates, distances and strides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanElements, convertLayout, elName, legs, moveInCourse, numbers, strideCount } from "../../src/features/tools/domain/arena.ts";
import { TEMPLATES, cloverleaf, fromTemplate, jumpCourse } from "../../src/features/tools/domain/arena-templates.ts";
import { checkBarrels } from "../../src/features/tools/domain/arena-checks.ts";
import { TOOLS_DEFAULTS } from "../../src/features/tools/config/tools-defaults.ts";

test("standard cloverleaf distances", () => {
  const l = cloverleaf();
  const ls = legs(l);
  assert.deepEqual(ls.map((x) => [x.fromNo, x.toNo]), [["Start", "1"], ["1", "2"], ["2", "3"]]);
  assert.equal(ls[1].distance, 90);
  assert.equal(ls[2].distance, 105);
  const [s, b1] = [l.elements[0], l.elements[1]];
  assert.equal(s.y - b1.y, 60);
  assert.deepEqual(checkBarrels(l), []);
});

test("editable cloverleaf: a small arena gets plain warnings", () => {
  const l = cloverleaf({ width: 100, length: 180, firstToSecond: 80 });
  const w = checkBarrels(l);
  assert.ok(w.some((x) => /side fence/.test(x)), w.join("; "));
  assert.ok(w.some((x) => /back fence/.test(x)), w.join("; "));
});

test("strides: jump-to-jump takes off take-off and landing room", () => {
  assert.equal(strideCount(60, 12, "jump", "jump"), 4);
  assert.equal(strideCount(72, 12, "jump", "oxer"), 5);
  assert.equal(strideCount(90, 12, "barrel", "barrel"), 7.5);
  assert.equal(strideCount(90, 0, "barrel", "barrel"), null);
  assert.equal(strideCount(18.3, 3.7, "jump", "jump", "m"), 4);
});

test("jump course has related distances of 5 and 4 strides", () => {
  const l = jumpCourse();
  const ls = legs(l);
  assert.equal(ls[0].strides, 5);
  assert.equal(ls[3].strides, 4);
  assert.equal(numbers(l.elements).join(","), "1,2,3,4,5,6,7,8");
});

test("feet and metres round-trip", () => {
  const l = cloverleaf();
  const m = convertLayout(l, "m");
  assert.equal(m.unit, "m");
  assert.equal(m.width, 45.7);
  assert.ok(Math.abs(legs(m)[1].distance - 27.4) < 0.15);
  const back = convertLayout(m, "ft");
  assert.ok(Math.abs(back.width - 150) < 0.5);
});

test("cleaning stored elements drops junk and keeps them inside the arena", () => {
  const out = cleanElements([{ id: "a", type: "barrel", x: 500, y: -4, rot: 370 }, { type: "dragon", x: 1, y: 1 }, null, { type: "cone", x: "x", y: 2 }], { width: 100, length: 200 });
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].x, out[0].y, out[0].rot], [100, 0, 10]);
});

test("each association's own minimums are checked", () => {
  const { wpra, nbha } = TOOLS_DEFAULTS.barrels;
  const l = cloverleaf({ width: 123, firstToSecond: 90 });
  assert.ok(checkBarrels(l, wpra).some((x) => /side fence/.test(x)));
  assert.ok(!checkBarrels(l, nbha).some((x) => /side fence/.test(x)));
});

test("every template builds, and letters are not part of the course", () => {
  for (const t of TEMPLATES) assert.ok(fromTemplate(t.value, "ft").width > 0, t.value);
  const d = fromTemplate("dressage40", "ft");
  assert.equal(legs(d).length, 0);
  const mixed = [{ id: "a", type: "barrel" }, { id: "l", type: "letter", label: "A" }, { id: "b", type: "cone" }];
  assert.equal(elName(mixed, "l"), "Letter A");
  assert.equal(elName(mixed, "b"), "Cone 2");
  assert.deepEqual(moveInCourse(mixed, "b", -1).map((e) => e.id), ["b", "l", "a"]);
  assert.equal(moveInCourse(mixed, "a", -1), mixed);
});
