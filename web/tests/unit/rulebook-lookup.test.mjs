import test from "node:test";
import assert from "node:assert/strict";
import { splitBook } from "../../src/features/admin-support/domain/split-book.ts";
import { parseBook } from "../../src/features/admin-support/domain/parse-book.ts";
import { ASSOCIATIONS } from "../../lib/rules/associations.ts";
import { onlyNamedBooks } from "../../src/features/chat-ai/domain/named-books.ts";

const BOOK = `Table of Contents
12.3. Barrel Race Details .................. 102
12.4. Slack .................. 104
12.3. Barrel Race Details
12.3.1. The race is timed. Riders use bright col -
ored drums in a tie-down pen.
12.3.2. A knocked barrel adds five (5) sec-
onds.
Test Rule Book 103
12.4. Rules for Slack and for the Order in
Which Riders Go
12.4.1. Slack is run after the show.
A tie-
down roper may go first.
`;

test("a rulebook is split by its rules, under the name of each section", () => {
  const parts = splitBook(BOOK, 1200);
  const slack = parts.find((p) => p.heading?.startsWith("12.4"));
  assert.equal(slack?.heading, "12.4 Rules for Slack and for the Order in Which Riders Go");
  const race = parts.find((p) => p.heading === "12.3 Barrel Race Details");
  assert.match(race?.body ?? "", /colored drums/);
  assert.match(race?.body ?? "", /five \(5\) seconds\./);
  assert.ok(!parts.some((p) => /\.{4}/.test(p.body)), "a line of the contents page was kept");
});

test("no passage is longer than the limit, and no words are lost", () => {
  const long = `1.1. ${"The rider goes when called. ".repeat(80)}`;
  const parts = splitBook(long, 400);
  assert.ok(parts.every((p) => p.body.length <= 400));
  assert.equal(parts.map((p) => p.body).join(" ").split(/\s+/).length, long.trim().split(/\s+/).length);
  assert.deepEqual(parts.map((p) => p.seq), parts.map((_, i) => i));
});

test("a passage never ends with the number of the next rule, and a bullet is no heading", () => {
  const parts = splitBook(`SECTION A. RUNS\n${Array.from({ length: 30 }, (_, i) => `${i + 1}. The rider in run ${i} waits for the call. b. Then goes.`).join(" ")}\n\u2022 ZQRA\nThe name belongs to it.`, 300);
  assert.ok(parts.length > 3);
  for (const p of parts) assert.doesNotMatch(p.body, /(?:^|\s)(?:\d+|[a-z])\.$/);
  assert.ok(parts.every((p) => p.heading === "SECTION A. RUNS"));
});

test("the page header on every page is left out", () => {
  const pages = Array.from({ length: 8 }, (_, i) => `${i + 1} Test Rule Book\n${i + 1}.1. Rule number ${i + 1} says something of its own.`).join("\n");
  assert.ok(splitBook(pages, 1200).every((p) => !p.body.includes("Test Rule Book")));
});

const FORM = { url: "https://example.org/rules.pdf", title: "Test Rule Book 2027", organization: "TRA", publisher: "Test Riders Association", year: "2027", replaces: "" };
const parse = (change = {}) => parseBook((k) => ({ ...FORM, ...change })[k] ?? "");

test("the form takes a public PDF address and plain names", () => {
  assert.deepEqual(parse(), { ...FORM, year: 2027, replaces: null });
  for (const bad of [{ url: "http://example.org/a.pdf" }, { title: "" }, { organization: "Two words" }, { publisher: "" }, { year: "27" }, { replaces: "x" }]) {
    assert.ok("error" in parse(bad), JSON.stringify(bad));
  }
});

const row = (title, publisher) => ({ title, publisher });
test("a named association's question keeps only its own books, and says when there is none", () => {
  const rows = [row("BBR World Finals Rules 2026", "Better Barrel Races"), row("WPRA Rule Book 2027", "Women's Professional Rodeo Association"), row("County fair results", null)];
  const nbha = onlyNamedBooks("What equipment is not allowed in NBHA barrel racing?", rows, ASSOCIATIONS);
  assert.deepEqual(nbha.rows.map((r) => r.title), ["County fair results"]);
  assert.deepEqual(nbha.missing.map((a) => a.short), ["NBHA"]);
  const wpra = onlyNamedBooks("wpra knocked barrel", rows, ASSOCIATIONS);
  assert.deepEqual(wpra.rows.map((r) => r.title), ["WPRA Rule Book 2027", "County fair results"]);
  assert.equal(wpra.missing.length, 0);
  assert.equal(onlyNamedBooks("knocked barrel", rows, ASSOCIATIONS).rows.length, 3);
});
