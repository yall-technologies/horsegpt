// Directory and Services: the database's short error codes turned into plain sentences.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DAILY, TRY_AGAIN, problemText } from "../../src/features/directory-services/domain/problems.ts";

const dir = new URL("../../supabase/migrations/", import.meta.url);
const sql = readdirSync(dir).filter((f) => /^202612251\d+_horsegpt_biz_.*\.sql$/.test(f)).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");

test("every code the directory's database raises has its own sentence", () => {
  // HG_BAD_STATUS only comes from a status no button sends.
  const codes = [...new Set(sql.match(/HG_[A-Z_]+/g))].filter((c) => c !== "HG_BAD_STATUS");
  assert.ok(codes.length > 20);
  assert.deepEqual(codes.filter((c) => problemText(c) === TRY_AGAIN), []);
});

test("a named limit is shown with today's number", () => {
  assert.equal(problemText("HG_LIMIT: 5 at most", "54000"), "5 is the most right now. Take one out first.");
  assert.equal(problemText("ERROR: HG_LIMIT: 2000 at most"), "2000 is the most right now. Take one out first.");
});

test("a daily limit says to come back tomorrow", () => {
  assert.equal(problemText("HG_DAY_LIMIT", "54000"), DAILY);
  assert.equal(problemText("HG_LIMIT: 20 bookings a day", "54000"), DAILY);
});

test("a value the table turns down asks the person to check the boxes", () => {
  for (const code of ["23514", "22P02", "22007", "22008", "23502", "22003"])
    assert.match(problemText('new row violates check constraint "x"', code), /too short, too long or not in the right form/, code);
});

test("anything unknown gets the plain try-again sentence, never the raw message", () => {
  for (const [message, code] of [[undefined, undefined], ["", ""], ["HG_SOMETHING_NEW", undefined], ['duplicate key value violates "biz_pkey"', "23505"], ["TypeError: fetch failed", undefined]])
    assert.equal(problemText(message, code), TRY_AGAIN, String(message));
});

test("a known word wins over the general box message", () => {
  assert.equal(problemText("HG_BAD_DAY", "22008"), "Check the day. It has to be a real day that hasn't passed.");
});
