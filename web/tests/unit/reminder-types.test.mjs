// Admin's list of reminder types, and "both" on the set-a-reminder form.
import test from "node:test";
import assert from "node:assert/strict";
import { parseTypeList } from "../../src/features/today-reminders/domain/type-list.ts";
import { parseSetReminder } from "../../src/features/today-reminders/domain/reminder-parse.ts";

const DEFAULT_LIST = "Farrier visit: trim, New shoes: new_shoes, Vaccine: vaccine, Coggins test: coggins, Health certificate: health_certificate, Deworming: deworm, Fecal egg count: fecal_count, Dental: float, Vet visit: vet_visit, Medicine: medication, Chiro or massage: therapy, Weigh-in: weight, Feed change: feed_change, Breeding check: breeding, Foal watch: breeding, Lesson: lessons, Training: training, Show entry: entries, Hauling: travel, Barn chore: barn, Bill to pay: money, Papers: documents, Buyer visit: sales";

test("the default list gives every type, in order", () => {
  const types = parseTypeList(DEFAULT_LIST);
  assert.equal(types.length, 23);
  assert.deepEqual(types[0], { name: "Farrier visit", area: "farrier", kind: "trim" });
  assert.deepEqual(types.find((t) => t.name === "Lesson"), { name: "Lesson", area: "lessons", kind: "event" });
  assert.equal(types.at(-1)?.name, "Buyer visit");
});

test("bad entries and repeats are dropped, spaces are trimmed", () => {
  const long = "x".repeat(61);
  const types = parseTypeList(`  Trim  :  trim , Nope: spaceship, : trim, No word, ${long}: trim, Trim: vaccine, Ride: training ,`);
  assert.deepEqual(types, [{ name: "Trim", area: "farrier", kind: "trim" }, { name: "Ride", area: "training", kind: "event" }]);
  assert.deepEqual(parseTypeList(""), []);
});

test("both sets the app and email; one channel stays one", () => {
  const set = (channel) => parseSetReminder({ event: "11111111-1111-1111-1111-111111111111", when: "day", channel });
  const both = set("both");
  assert.deepEqual(both.ok && both.value.channels, ["app", "email"]);
  const email = set("email");
  assert.deepEqual(email.ok && email.value.channels, ["email"]);
});
