// The draw order staff pastes to cut an event's video into clips.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAW_ROWS_MAX, clockTime, parseDrawOrder, parseTime } from "../../src/features/video-ai/domain/draw-order.ts";

test("a time is read as seconds, minutes or hours", () => {
  assert.equal(parseTime("75"), 75);
  assert.equal(parseTime(" 75.5 "), 75.5);
  assert.equal(parseTime("1:15"), 75);
  assert.equal(parseTime("1:02:15"), 3735);
  for (const bad of ["", "abc", "-4", "1:75", "1:60:00", "1:2:3:4", "1.5:00", "1e3", "1000000"]) assert.equal(parseTime(bad), null, bad);
});

test("a place in a video is written the way a player shows it", () => {
  assert.equal(clockTime(5), "0:05");
  assert.equal(clockTime(75.9), "1:15");
  assert.equal(clockTime(3735), "1:02:15");
});

test("good lines become rows, with commas or tabs, and a heading is passed over", () => {
  const r = parseDrawOrder("Draw, Horse, Rider, Start\n\n1, Sample Comet, Sample Rider, 1:15\n2\tSample Star\t\t130\t175\n");
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows, [
    { draw_no: 1, horse: "Sample Comet", rider: "Sample Rider", start_s: 75 },
    { draw_no: 2, horse: "Sample Star", rider: "", start_s: 130, end_s: 175 },
  ]);
});

test("each bad line says what is wrong with it", () => {
  const long = "x".repeat(121);
  const r = parseDrawOrder([
    "1, Sample Comet, Sample Rider, 10",
    "1, Sample Star, Sample Rider, 20",
    "0, Sample Comet, Sample Rider, 30",
    "3, Sample Comet, Sample Rider",
    "4, , , 40",
    `5, ${long}, Sample Rider, 50`,
    "6, Sample Comet, Sample Rider, soon",
    "7, Sample Comet, Sample Rider, 60, 50",
  ].join("\r\n"));
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3, 4, 5, 6, 7, 8]);
  assert.match(r.errors[0].message, /twice/);
});

test("too long a list is refused", () => {
  const text = Array.from({ length: DRAW_ROWS_MAX + 1 }, (_, i) => `${i + 1}, Sample Comet, Sample Rider, ${i}`).join("\n");
  assert.equal(parseDrawOrder(text).errors.length, 1);
});
