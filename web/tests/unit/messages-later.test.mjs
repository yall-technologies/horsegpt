// Messages set for later: what the screens promise, and the timed jobs' part in sending them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BATCH, STOP_MS, inBatches } from "../../src/features/today-reminders/domain/in-batches.ts";
import { laterEmpty, laterHow, laterNotice, laterStateOf } from "../../src/features/messages/domain/later-words.ts";
import { errorText } from "../../src/features/messages/domain/error-text.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");

test("only a running schedule earns the words 'sends by itself'", () => {
  assert.match(laterHow("send", "timed"), /sends by itself/);
  for (const state of ["waits", "off"]) assert.doesNotMatch(laterHow("send", state), /by itself/, state);
  assert.match(laterHow("send", "waits"), /anyone opens Messages/);
  assert.match(laterHow("remind", "waits"), /anyone opens Messages/);
  assert.equal(laterNotice("timed"), null);
  assert.notEqual(laterNotice("waits"), laterNotice("off"));
});

test("the empty list doesn't send anyone to a button that is switched off, in English or Spanish", () => {
  for (const state of ["timed", "waits"]) assert.match(laterEmpty(state), /tap the plus sign/, state);
  assert.doesNotMatch(laterEmpty("off"), /tap/);
  assert.match(laterEmpty("off"), /switched off/);
  const es = JSON.parse(read("src/core/i18n/es-ui.json"));
  for (const state of ["timed", "off"]) assert.ok(es[laterEmpty(state)], state);
});

test("no answer from the database promises less, not more", () => {
  for (const answer of [null, undefined, "", "on", true]) assert.equal(laterStateOf(answer), "waits");
  assert.equal(laterStateOf("timed"), "timed");
  assert.equal(laterStateOf("off"), "off");
});

test("a message that was too late says so", () => assert.match(errorText("HG_SCHED_LATE: too long past its time"), /passed by too long/));

test("a round asks again while batches come back full, and stops when its time is up", async () => {
  const left = [BATCH, BATCH, 3, BATCH];
  assert.equal(await inBatches(async () => left.shift()), 2 * BATCH + 3);
  assert.equal(left.length, 1);
  let now = 0;
  assert.equal(await inBatches(async () => { now += STOP_MS; return BATCH; }, () => now), 2 * BATCH);
});

test("the 5-minute reminder job sends them, before emails can stop it", () => {
  const job = read("src/features/today-reminders/services/reminders-cron.ts").split("export const remindersCronGet")[1];
  assert.ok(job.includes("await laterSent(svc)"), "the job doesn't send them");
  assert.ok(job.indexOf("laterSent(svc)") < job.indexOf("svc_email_begin"), "emails come first");
  assert.match(read("src/core/jobs/schedule.ts"), /"\/api\/cron\/reminders"/);
});
