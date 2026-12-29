// What a Coggins or a flyer that waited in line becomes once it is read, with nobody there to check it (domain/paper-filing.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsFiling, flyerFiling } from "../../src/features/uploads-documents/domain/paper-filing.ts";

const TODAY = "2026-12-29";
const paper = (over = {}) => ({ is_coggins: true, horse_name: "Sample Dash", test_date: "2026-11-02", expires_on: "", result: "Negative", lab: "Sample Lab", accession_no: "S-1", vet_name: "Dr. Sample", notes: "", ...over });
const file = (over, names = ["Dash", "SAMPLE DASH"]) => cogginsFiling(paper(over), names, TODAY);

test("a plain negative that names this horse is filed with its dates", () => {
  const f = file();
  assert.deepEqual([f.testedOn, f.goodUntil, f.details], ["2026-11-02", "2027-11-02", { result: "negative", lab: "Sample Lab", accession_no: "S-1", givenBy: "Dr. Sample", name_on_paper: "Sample Dash" }]);
  assert.match(f.body, /The result is negative/);
});

test("no date is ever filled in: a missing, impossible, future or crossed date sends the paper back", () => {
  for (const over of [{ test_date: "" }, { test_date: "2026-02-31" }, { test_date: "not shown" }, { test_date: "2026-12-30" }, { expires_on: "2026-11-02" }, { expires_on: "2025-11-02" }]) {
    const f = file(over);
    assert.ok("back" in f, JSON.stringify(over));
    assert.match(f.back, /test date couldn't be read/);
  }
});

test("a printed end date counts, but never past a year from the test", () => {
  assert.equal(file({ expires_on: "2027-05-02" }).goodUntil, "2027-05-02");
  assert.equal(file({ expires_on: "2037-11-02" }).goodUntil, "2027-11-02");
});

test("a result that isn't proven is left off, and the member is asked to look", () => {
  const unproven = [
    [{ result: "" }, /plain negative or positive/], [{ result: "Pending" }, /plain negative or positive/], [{ result: "Not negative" }, /plain negative or positive/],
    [{ horse_name: "Sample Comet" }, /names Sample Comet, not Dash/], [{ horse_name: "" }, /name couldn't be read/],
  ];
  for (const [over, why] of unproven) {
    const f = file(over);
    assert.equal(f.testedOn, "2026-11-02");
    assert.equal("result" in f.details, false, JSON.stringify(over));
    assert.match(f.title, /^Look at/);
    assert.match(f.body, why);
  }
  assert.equal("result" in file({}, []).details, false, "a horse with no name here proves nothing");
});

test("a positive always warns, whichever horse the paper names", () => {
  for (const over of [{ result: "Positive" }, { result: "POSITIVE", horse_name: "Sample Comet" }]) {
    const f = file(over);
    assert.equal(f.details.result, "positive");
    assert.match(f.title, /POSITIVE/);
    assert.match(f.body, /Call your vet now/);
  }
});

test("a paper that isn't a Coggins files nothing here: it is read as what it is", () => assert.equal(file({ is_coggins: false }), null));

test("a positive with no date on it still warns", () => {
  assert.match(file({ test_date: "", result: "Positive" }).back, /reads POSITIVE.*Call your vet now.*test date couldn't be read/);
  assert.doesNotMatch(file({ test_date: "" }).back, /POSITIVE/);
});

const flyer = (over = {}) => ({ is_event_flyer: true, name: "Sample Bash", kind: "jackpot", starts_on: "2027-04-17", ends_on: "2027-04-18", venue: "Sample Arena", city: "Weatherford", state: "TX", entries_close: "2027-04-10",
  payment_link: null, contact: null, about: null, stall_price: 35, rv_price: null, classes: [{ name: "Open 4D", entry_fee: 50, added_money: null, starts: null }], ...over });

test("a flyer becomes a draft with what it shows", () => {
  const f = flyerFiling(flyer(), "abcdef12-0000");
  assert.equal(f.event.name, "Sample Bash");
  assert.equal(f.event.slug, "sample-bash-abcdef12");
  assert.equal(f.event.starts_on, "2027-04-17");
  assert.deepEqual(f.classes, [{ name: "Open 4D", entry_fee_cents: 5000, added_money_cents: 0 }]);
  assert.deepEqual(f.extras.map((x) => [x.kind, x.price_cents]), [["stall", 3500]]);
});

test("a flyer with no real first day makes no event, and other days that aren't real are left empty", () => {
  for (const starts_on of [null, "", "2027-02-31", "April 17"]) assert.match(flyerFiling(flyer({ starts_on }), "a").back, /date of the event couldn't be read/);
  const f = flyerFiling(flyer({ ends_on: "2027-04-31", entries_close: "2027-02-30" }), "a");
  assert.deepEqual([f.event.ends_on, f.event.entries_close_at], [null, null]);
  assert.equal(flyerFiling(flyer({ is_event_flyer: false }), "a"), null, "it is read as what it is");
});
