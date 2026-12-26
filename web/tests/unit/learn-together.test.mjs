// Unit tests for learning with other people (seats in words, grouping, dates, the calendar file).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayWords, finishedCount, groupFound, groupLive, icsEscape, icsText, localInput, nextCourse, reasonWords, seatsWords } from "../../src/features/learn/domain/together.ts";

test("seats in words", () => {
  assert.equal(seatsWords(null, 4), "Room for everyone");
  assert.equal(seatsWords(10, 4), "6 of 10 seats left");
  assert.equal(seatsWords(1, 0), "1 of 1 seat left");
  assert.equal(seatsWords(3, 5), "Every seat is taken");
});

test("live lessons are grouped into coming up and past", () => {
  const row = (id, over) => ({ id, mine: false, seated: false, over: false, cancelled: false, ...over });
  const g = groupLive([row("a", { mine: true }), row("b", { seated: true }), row("c"), row("d", { cancelled: true }), row("e", { over: true }), row("f", { over: true, seated: true })]);
  const ids = (rows) => rows.map((r) => r.id);
  assert.deepEqual([ids(g.mine), ids(g.seated), ids(g.open), ids(g.past)], [["a"], ["b"], ["c"], ["f"]]);
});

test("search results keep a set order and drop empty groups", () => {
  assert.deepEqual(groupFound([{ kind: "word" }, { kind: "course" }]).map((g) => g.label), ["Courses", "Horse words"]);
});

test("paths, dates and report words", () => {
  const courses = [{ lessons: 2, done: 2 }, { lessons: 3, done: 1 }];
  assert.equal(nextCourse(courses), courses[1]);
  assert.equal(finishedCount(courses), 1);
  assert.equal(dayWords("2027-01-05"), "Jan 5, 2027");
  assert.match(localInput("2027-01-05T12:30:00Z"), /^2027-01-0\dT\d\d:\d\d$/);
  assert.equal(localInput("nope"), "");
  assert.equal(reasonWords("spam"), "It's spam");
});

test("the calendar file escapes text and folds only long lines", () => {
  assert.equal(icsEscape("a,b;c\\d\r\ne\nf"), "a\\,b\\;c\\\\d\\ne\\nf");
  const text = icsText({ id: "x", title: "Turns, part 2", startsAt: "2027-01-05T18:00:00Z", minutes: 45, about: "é".repeat(100) }, new Date("2027-01-01T00:00:00Z"));
  assert.ok(text.includes("DTSTART:20270105T180000Z\r\nDTEND:20270105T184500Z\r\nSUMMARY:Turns\\, part 2\r\n"));
  assert.ok(text.endsWith("END:VCALENDAR\r\n"));
  assert.ok(text.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(text.replace(/\r\n /g, "").includes(`DESCRIPTION:${"é".repeat(100)}\r\n`));
});
